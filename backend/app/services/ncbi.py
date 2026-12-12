import logging
import os
import re
import time
import xml.etree.ElementTree as ET
from io import StringIO
from threading import Lock
from typing import Optional

import requests
from Bio import SeqIO
from dotenv import load_dotenv

# Cargar variables del archivo .env
load_dotenv()

logger = logging.getLogger(__name__)

# ==========================================================
# CONFIGURACIÓN
# ==========================================================
NCBI_BASE_URL = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"

NCBI_TOOL = os.getenv("NCBI_TOOL", "BioGenAnalyzer")
NCBI_EMAIL = os.getenv("NCBI_EMAIL", "")
NCBI_API_KEY = os.getenv("NCBI_API_KEY", "")

# Sin API key: 3 solicitudes/s. Con API key: 10 solicitudes/s.
INTERVALO_NCBI = 0.11 if NCBI_API_KEY else 0.36

TAMANO_LOTE_FASTA = 200
MARGEN_MAXIMO_CDS = 1000

# [0-9] y no \d: \d también acepta dígitos de otros alfabetos.
REGEX_NUMERICO = re.compile(r"[0-9]+")
REGEX_MRNA = re.compile(r"(NM|XM)_[0-9]+(\.[0-9]+)?")

_bloqueo_ncbi = Lock()
_proximo_turno = 0.0


# ==========================================================
# CONTROL DE VELOCIDAD Y SOLICITUD BASE
# ==========================================================
def _esperar_turno() -> None:
    """
    Reserva un turno respetando el intervalo mínimo entre solicitudes.
    El bloqueo solo protege la reserva: la espera y la petición HTTP
    se hacen fuera de él, así varios usuarios no se encolan.
    """
    global _proximo_turno

    with _bloqueo_ncbi:
        ahora = time.monotonic()
        inicio = max(ahora, _proximo_turno)
        _proximo_turno = inicio + INTERVALO_NCBI

    espera = inicio - ahora
    if espera > 0:
        time.sleep(espera)


def _solicitar_ncbi(
    servicio: str,
    parametros: dict,
    retmode: str,
    timeout: int = 30
) -> requests.Response:
    """Petición base a E-utilities con reintentos ante 429/5xx transitorios."""
    url = f"{NCBI_BASE_URL}{servicio}.fcgi"

    parametros = {**parametros, "tool": NCBI_TOOL, "retmode": retmode}
    if NCBI_EMAIL:
        parametros["email"] = NCBI_EMAIL
    if NCBI_API_KEY:
        parametros["api_key"] = NCBI_API_KEY

    respuesta = None

    for intento in range(3):
        _esperar_turno()

        try:
            respuesta = requests.get(url, params=parametros, timeout=timeout)
        except requests.exceptions.Timeout:
            raise RuntimeError("NCBI tardó demasiado en responder.")
        except requests.exceptions.RequestException:
            raise RuntimeError("No fue posible conectar con NCBI.")

        if respuesta.status_code in (429, 502, 503, 504) and intento < 2:
            time.sleep(1.5 * (intento + 1))
            continue
        break

    if respuesta.status_code == 429:
        raise RuntimeError(
            "NCBI limitó temporalmente las solicitudes. "
            "Espera un momento antes de intentarlo nuevamente."
        )

    try:
        respuesta.raise_for_status()
    except requests.exceptions.HTTPError:
        raise RuntimeError(
            f"NCBI respondió con un error (HTTP {respuesta.status_code})."
        )

    return respuesta


def _consultar_ncbi(servicio: str, parametros: dict) -> dict:
    """Consulta que devuelve JSON."""
    respuesta = _solicitar_ncbi(servicio, parametros, "json", timeout=20)
    try:
        return respuesta.json()
    except ValueError:
        raise RuntimeError("NCBI devolvió una respuesta no válida.")


def _consultar_ncbi_xml(servicio: str, parametros: dict) -> ET.Element:
    """Consulta que devuelve XML."""
    respuesta = _solicitar_ncbi(servicio, parametros, "xml")
    try:
        return ET.fromstring(respuesta.content)
    except ET.ParseError:
        raise RuntimeError(
            "No fue posible interpretar el XML devuelto por NCBI."
        )


def _consultar_ncbi_texto(servicio: str, parametros: dict) -> str:
    """Consulta que devuelve texto plano."""
    return _solicitar_ncbi(servicio, parametros, "text").text


def _validar_gene_id(gene_id: str) -> None:
    if not isinstance(gene_id, str) or not REGEX_NUMERICO.fullmatch(gene_id):
        raise ValueError("El GeneID debe ser numérico.")


# ==========================================================
# BÚSQUEDA DE GENES
# ==========================================================
def buscar_genes(
    termino: str,
    taxid: str = "9606",
    max_resultados: int = 10
) -> list[dict]:
    """
    Busca genes por GeneID, símbolo o nombre.
    Homo sapiens (TaxID 9606) es el organismo predeterminado.
    """
    # Las comillas romperían la consulta entre comillas de NCBI.
    termino = termino.strip().replace('"', "")

    if not termino:
        raise ValueError("Debes escribir un ID o nombre de gen.")

    if not REGEX_NUMERICO.fullmatch(taxid):
        raise ValueError("El TaxID del organismo no es válido.")

    if not 1 <= max_resultados <= 20:
        raise ValueError("El máximo de resultados debe estar entre 1 y 20.")

    if REGEX_NUMERICO.fullmatch(termino):
        gene_ids = [termino]
    else:
        datos_busqueda = _consultar_ncbi("esearch", {
            "db": "gene",
            "term": f'("{termino}"[All Fields]) AND {taxid}[Taxonomy ID]',
            "retmax": max_resultados,
            "sort": "relevance",
        })

        resultados_busqueda = datos_busqueda.get("esearchresult", {})

        if resultados_busqueda.get("error"):
            raise RuntimeError("NCBI no pudo completar la búsqueda.")

        gene_ids = resultados_busqueda.get("idlist", [])

    if not gene_ids:
        return []

    datos_resumen = _consultar_ncbi("esummary", {
        "db": "gene",
        "id": ",".join(gene_ids),
        "version": "2.0",
    })

    resultados = datos_resumen.get("result", {})
    genes = []

    for gene_id in gene_ids:
        info = resultados.get(gene_id)

        if not info or info.get("error"):
            genes.append({
                "gene_id": gene_id,
                "encontrado": False,
                "mensaje": "No se encontró información para este gen."
            })
            continue

        organismo = info.get("organism") or {}

        genes.append({
            "gene_id": gene_id,
            "encontrado": True,
            "nombre": info.get("name"),
            "descripcion": info.get("description"),
            "organismo": organismo.get("scientificname"),
            "taxid": organismo.get("taxid"),
            "cromosoma": info.get("chromosome"),
            "ubicacion_citogenetica": info.get("maplocation"),
            "sinonimos": info.get("otheraliases"),
            "resumen": info.get("summary"),
            "genomicinfo": info.get("genomicinfo", []),
            "fuente": "NCBI Gene"
        })

    return genes


# ==========================================================
# PROTEÍNAS REFSEQ VINCULADAS A UN GEN
# ==========================================================
PREFIJOS_PROTEINA = ("NP_", "XP_", "YP_", "WP_")


def _ordenar_proteinas(accesiones) -> list[dict]:
    """Sin duplicados, con las curadas (NP_) primero."""
    unicas = list(dict.fromkeys(str(a) for a in accesiones if a))
    unicas.sort(key=lambda a: (not a.startswith("NP_"), a))
    return [
        {"accesion": a, "base_datos": "NCBI RefSeq Protein"}
        for a in unicas
    ]


def _proteinas_desde_xml(raiz: ET.Element) -> list[str]:
    """Accesiones de proteína presentes en el registro del gen (EFetch)."""
    accesiones = []

    for comentario in raiz.iter("Gene-commentary"):
        nodo = comentario.find("Gene-commentary_accession")
        accesion = nodo.text.strip() if nodo is not None and nodo.text else ""

        if accesion.startswith(PREFIJOS_PROTEINA):
            accesiones.append(accesion)

    return accesiones


def _proteinas_por_elink(gene_id: str) -> list[str]:
    datos = _consultar_ncbi("elink", {
        "dbfrom": "gene",
        "db": "protein",
        "id": gene_id,
        "linkname": "gene_protein_refseq",
        "cmd": "neighbor",
        "idtype": "acc",
    })

    accesiones = []
    for linkset in datos.get("linksets", []):
        for base in linkset.get("linksetdbs", []):
            accesiones.extend(base.get("links", []))
    return accesiones


def _proteinas_por_busqueda(raiz: ET.Element) -> list[str]:
    """Último recurso: búsqueda por símbolo y organismo en la base protein."""
    nodo_simbolo = raiz.find(".//Gene-ref_locus")
    nodo_organismo = raiz.find(".//Org-ref_taxname")

    simbolo = nodo_simbolo.text.strip() if nodo_simbolo is not None and nodo_simbolo.text else ""
    organismo = nodo_organismo.text.strip() if nodo_organismo is not None and nodo_organismo.text else ""

    if not simbolo or not organismo:
        return []

    simbolo = simbolo.replace('"', "")
    organismo = organismo.replace('"', "")

    datos = _consultar_ncbi("esearch", {
        "db": "protein",
        "term": f'{simbolo}[GENE] AND "{organismo}"[ORGN] AND srcdb_refseq[PROP]',
        "retmax": 100,
        "idtype": "acc",
    })

    return datos.get("esearchresult", {}).get("idlist", [])


def obtener_proteinas_refseq_vinculadas(
    gene_id: str,
    raiz: Optional[ET.Element] = None
) -> list[dict]:
    """
    Proteínas RefSeq de un gen. Orden de intentos:
    1) registro del gen (EFetch XML): ligado al GeneID exacto.
    2) ELink gene -> protein.
    3) Búsqueda por símbolo y organismo.
    Si se pasa `raiz` (XML ya descargado) se evita repetir la consulta.
    """
    _validar_gene_id(gene_id)

    if raiz is None:
        raiz = _consultar_ncbi_xml("efetch", {"db": "gene", "id": gene_id})

    accesiones = _proteinas_desde_xml(raiz)
    if accesiones:
        return _ordenar_proteinas(accesiones)

    logger.warning("El registro del gen %s no lista proteínas; se prueba ELink.", gene_id)

    try:
        accesiones = _proteinas_por_elink(gene_id)
    except RuntimeError:
        accesiones = []
    if accesiones:
        return _ordenar_proteinas(accesiones)

    logger.warning("ELink vacío para el gen %s; se busca por símbolo y organismo.", gene_id)

    try:
        accesiones = _proteinas_por_busqueda(raiz)
    except RuntimeError:
        accesiones = []

    if not accesiones:
        logger.warning("No se encontraron proteínas RefSeq para el gen %s.", gene_id)

    return _ordenar_proteinas(accesiones)

# ==========================================================
# DETALLE GENÓMICO
# ==========================================================
def obtener_detalle_genomico(gene_id: str) -> dict:
    """
    Recupera información ampliada de un gen mediante EFetch,
    ESummary y ELink: tipo de gen, estado, sinónimos, resumen,
    coordenadas, transcritos y proteínas.
    """
    _validar_gene_id(gene_id)

    raiz = _consultar_ncbi_xml("efetch", {"db": "gene", "id": gene_id})

    registro = raiz.find("Entrezgene")

    if registro is None:
        raise ValueError(
            f"NCBI no devolvió un registro para el GeneID {gene_id}."
        )

    def obtener_texto(elemento, etiqueta):
        if elemento is None:
            return None
        nodo = elemento.find(etiqueta)
        if nodo is None or nodo.text is None:
            return None
        return nodo.text.strip()

    gen = registro.find("Entrezgene_gene/Gene-ref")

    simbolo = obtener_texto(gen, "Gene-ref_locus")
    descripcion = obtener_texto(gen, "Gene-ref_desc")
    ubicacion = obtener_texto(gen, "Gene-ref_maploc")

    sinonimos = []
    if gen is not None:
        for nodo in gen.findall("Gene-ref_syn/Gene-ref_syn_E"):
            if nodo.text:
                sinonimos.append(nodo.text.strip())

    nodo_tipo = registro.find("Entrezgene_type")
    tipo_gen = nodo_tipo.get("value") if nodo_tipo is not None else None

    nodo_estado = registro.find(
        "Entrezgene_track-info/Gene-track/Gene-track_status"
    )
    estado = nodo_estado.get("value") if nodo_estado is not None else None

    estados = {
        "live": "vigente",
        "secondary": "reemplazado",
        "discontinued": "discontinuado",
    }

    resumen = obtener_texto(registro, "Entrezgene_summary")

    # Coordenadas cromosómicas mediante ESummary
    datos_posicion = _consultar_ncbi("esummary", {
        "db": "gene",
        "id": gene_id,
        "version": "2.0",
    })

    informacion_gen = datos_posicion.get("result", {}).get(gene_id, {})
    datos_genomicos = informacion_gen.get("genomicinfo", [])

    coordenadas_genomicas = []

    for ubicacion_genomica in datos_genomicos:
        chrstart = ubicacion_genomica.get("chrstart")
        chrstop = ubicacion_genomica.get("chrstop")

        if chrstart is None or chrstop is None:
            continue

        try:
            chrstart = int(chrstart)
            chrstop = int(chrstop)
        except (ValueError, TypeError):
            continue

        coordenadas_genomicas.append({
            "cromosoma": ubicacion_genomica.get("chrloc"),
            "accesion_referencia": ubicacion_genomica.get("chraccver"),
            # Coordenadas originales de NCBI (base cero)
            "inicio_ncbi": chrstart,
            "fin_ncbi": chrstop,
            # Coordenadas convertidas a base uno
            "inicio_1_based": min(chrstart, chrstop) + 1,
            "fin_1_based": max(chrstart, chrstop) + 1,
            "orientacion": "directa" if chrstart <= chrstop else "reversa",
            "numero_exones": ubicacion_genomica.get("exoncount"),
        })

    # Una entrada por accesión (la accesión identifica la secuencia).
    referencias_genomicas_dict = {}
    transcritos_dict = {}
    proteinas_dict = {}

    for comentario in registro.iter("Gene-commentary"):
        accession = obtener_texto(comentario, "Gene-commentary_accession")

        if not accession:
            continue

        etiqueta = obtener_texto(comentario, "Gene-commentary_label")
        tipo_comentario = comentario.find("Gene-commentary_type")
        tipo = (
            tipo_comentario.get("value")
            if tipo_comentario is not None
            else None
        )

        elemento = {"accesion": accession, "nombre": etiqueta, "tipo": tipo}

        if accession.startswith(("NC_", "NG_", "NT_", "NW_", "NZ_")):
            coleccion = referencias_genomicas_dict
        elif accession.startswith(("NM_", "NR_", "XM_", "XR_")):
            coleccion = transcritos_dict
        elif accession.startswith(("NP_", "XP_", "YP_", "WP_")):
            coleccion = proteinas_dict
        else:
            continue

        anterior = coleccion.get(accession)

        if anterior is None or (not anterior["nombre"] and elemento["nombre"]):
            coleccion[accession] = elemento

    proteinas_refseq = obtener_proteinas_refseq_vinculadas(gene_id, raiz)
    
    return {
        "gene_id": gene_id,
        "encontrado": True,
        "simbolo": simbolo,
        "descripcion": descripcion,
        "tipo_gen": tipo_gen,
        "estado_registro": estados.get(estado, estado),
        "sinonimos": sinonimos,
        "resumen_funcional": resumen,
        "ubicacion_citogenetica": ubicacion,
        "coordenadas_genomicas": coordenadas_genomicas,
        "referencias_genomicas": list(referencias_genomicas_dict.values()),
        "transcritos": list(transcritos_dict.values()),
        "proteinas": list(proteinas_dict.values()),
        "proteinas_refseq_vinculadas": proteinas_refseq,
        "fuente": "NCBI Gene - EFetch, ESummary y ELink",
    }


# ==========================================================
# FASTA
# ==========================================================
def _parsear_fasta(texto: str) -> list[dict]:
    """Interpreta texto FASTA (uno o varios registros)."""
    registros = []
    actual = None

    for linea in texto.splitlines():
        linea = linea.strip()

        if not linea:
            continue

        if linea.startswith(">"):
            if actual is not None:
                registros.append(actual)

            partes = linea[1:].split(maxsplit=1)
            actual = {
                "accesion": partes[0] if partes else "",
                "descripcion": partes[1] if len(partes) > 1 else "",
                "encabezado": linea[1:].strip(),
                "fragmentos": []
            }
        elif actual is not None:
            actual["fragmentos"].append(linea)

    if actual is not None:
        registros.append(actual)

    for registro in registros:
        secuencia = "".join(registro.pop("fragmentos"))
        registro["secuencia"] = secuencia
        registro["longitud"] = len(secuencia)

    return registros


def obtener_secuencias_proteinas(gene_id: str) -> dict:
    """
    Recupera las secuencias FASTA de las proteínas RefSeq
    vinculadas a un gen (consultas por lotes).
    """
    _validar_gene_id(gene_id)

    proteinas = obtener_proteinas_refseq_vinculadas(gene_id)

    if not proteinas:
        return {
            "gene_id": gene_id,
            "simbolo": None,
            "total_proteinas": 0,
            "secuencias": [],
            "fuente": "NCBI Protein - EFetch FASTA"
        }

    accesiones = [p["accesion"] for p in proteinas]
    secuencias = []

    # Lotes para no superar el largo máximo de la URL.
    for i in range(0, len(accesiones), TAMANO_LOTE_FASTA):
        lote = accesiones[i:i + TAMANO_LOTE_FASTA]

        fasta = _consultar_ncbi_texto("efetch", {
            "db": "protein",
            "id": ",".join(lote),
            "rettype": "fasta",
        })

        for registro in _parsear_fasta(fasta):
            registro.pop("encabezado", None)
            secuencias.append(registro)

    return {
        "gene_id": gene_id,
        "simbolo": None,
        "total_proteinas": len(secuencias),
        "secuencias": secuencias,
        "fuente": "NCBI Protein - EFetch FASTA"
    }


def obtener_secuencia_mrna(accesion: str) -> dict:
    """
    Recupera la secuencia FASTA de un transcrito RefSeq de tipo mRNA.
    Acepta accesiones NM_ (curado) y XM_ (predicho).
    """
    accesion = accesion.strip().upper()

    if not REGEX_MRNA.fullmatch(accesion):
        raise ValueError(
            "La accesión debe corresponder a un transcrito "
            "RefSeq de tipo mRNA (NM_ o XM_)."
        )

    fasta = _consultar_ncbi_texto("efetch", {
        "db": "nuccore",
        "id": accesion,
        "rettype": "fasta",
    })

    if not fasta.strip():
        raise ValueError(
            "NCBI no devolvió una secuencia para esta accesión."
        )

    registros = _parsear_fasta(fasta)

    if not registros:
        raise RuntimeError(
            "NCBI no devolvió la secuencia en formato FASTA válido."
        )

    registro = registros[0]
    secuencia = registro["secuencia"].upper()

    if not secuencia:
        raise ValueError("El registro de NCBI no contiene una secuencia.")

    encabezado = registro["encabezado"]

    return {
        "accesion_solicitada": accesion,
        "encabezado": encabezado,
        "secuencia": secuencia,
        "fasta": f">{encabezado}\n{secuencia}",
        "longitud": len(secuencia),
        "tipo_secuencia": "mRNA",
        "fuente": "NCBI RefSeq - Nucleotide EFetch",
    }


# ==========================================================
# CDS DE UN TRANSCRITO REFSEQ (para el detector de variantes)
# ==========================================================
def obtener_cds_refseq(accesion: str, margen: Optional[int] = None) -> dict:
    """
    Devuelve la secuencia de un mRNA RefSeq y las coordenadas de su CDS
    en el formato que usa el detector de variantes en modo manual:
    inicio_cds y fin_cds 1-based e inclusivos, y marco_lectura (codon_start).

    Si se indica `margen`, la secuencia se recorta a la CDS más ese número
    de nucleótidos a cada lado y las coordenadas se ajustan al recorte.
    """
    accesion = accesion.strip().upper()

    if not REGEX_MRNA.fullmatch(accesion):
        raise ValueError(
            "La accesión debe corresponder a un transcrito "
            "RefSeq de tipo mRNA (NM_ o XM_)."
        )

    if margen is not None and not 0 <= margen <= MARGEN_MAXIMO_CDS:
        raise ValueError(
            f"El margen debe estar entre 0 y {MARGEN_MAXIMO_CDS} nucleótidos."
        )

    texto = _consultar_ncbi_texto("efetch", {
        "db": "nuccore",
        "id": accesion,
        "rettype": "gb",
    })

    if not texto.strip():
        raise ValueError("NCBI no devolvió un registro para esta accesión.")

    try:
        registro = SeqIO.read(StringIO(texto), "genbank")
    except Exception:
        logger.exception("No se pudo interpretar el GenBank de %s", accesion)
        raise RuntimeError(
            "No fue posible interpretar el registro GenBank devuelto por NCBI."
        )

    cds = [f for f in registro.features if f.type == "CDS"]

    if not cds:
        raise ValueError(
            "Este transcrito no tiene una CDS anotada "
            "(puede ser un ARN no codificante)."
        )

    caracteristica = cds[0]

    inicio = int(caracteristica.location.start) + 1   # 1-based
    fin = int(caracteristica.location.end)            # inclusivo

    try:
        marco = int(caracteristica.qualifiers.get("codon_start", ["1"])[0])
    except (ValueError, TypeError):
        marco = 1
    if marco not in (1, 2, 3):
        marco = 1

    secuencia = str(registro.seq).upper()
    longitud_original = len(secuencia)

    desplazamiento = 0
    recortada = False
    encabezado = f"{registro.id} {registro.description}".strip()

    if margen is not None:
        corte_inicio = max(0, inicio - 1 - margen)
        corte_fin = min(longitud_original, fin + margen)

        secuencia = secuencia[corte_inicio:corte_fin]
        desplazamiento = corte_inicio
        inicio -= corte_inicio
        fin -= corte_inicio
        recortada = True
        encabezado += f" [región {corte_inicio + 1}..{corte_fin}]"

    producto = caracteristica.qualifiers.get("product", [None])[0]
    proteina = caracteristica.qualifiers.get("protein_id", [None])[0]

    return {
        "accesion": registro.id,
        "accesion_solicitada": accesion,
        "encabezado": encabezado,
        "secuencia": secuencia,
        "fasta": f">{encabezado}\n{secuencia}",
        "longitud": len(secuencia),
        "longitud_original": longitud_original,
        "inicio_cds": inicio,
        "fin_cds": fin,
        "marco_lectura": marco,
        "cds_compuesta": len(caracteristica.location.parts) > 1,
        "proteina_accesion": proteina,
        "producto": producto,
        "recortada": recortada,
        "desplazamiento": desplazamiento,
        "fuente": "NCBI RefSeq - GenBank",
    }