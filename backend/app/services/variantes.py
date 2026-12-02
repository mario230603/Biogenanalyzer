import logging
import re
from typing import Optional

from Bio.Align import PairwiseAligner, substitution_matrices
from Bio.Seq import Seq

logger = logging.getLogger(__name__)

# ==========================================================
# CONFIGURACIÓN
# ==========================================================
ALFABETO_VALIDO = set("ACGTRYSWKMBDHVN")
LONGITUD_MAXIMA = 5000  # Única fuente del límite; la API debe importarla.
LONGITUD_MAXIMA_ALINEAMIENTO_VISUAL = 10000
CODONES_STOP = {"TAA", "TAG", "TGA"}

# Alineamiento de ADN
PUNTUACION_COINCIDENCIA = 2
PUNTUACION_DISCORDANCIA = -1
PENALIZACION_APERTURA_GAP = -5
PENALIZACION_EXTENSION_GAP = -1

# Alineamiento de proteínas (BLOSUM62)
PROTEINA_APERTURA_GAP = -10
PROTEINA_EXTENSION_GAP = -0.5
MATRIZ_BLOSUM62 = substitution_matrices.load("BLOSUM62")


# ==========================================================
# EXCEPCIONES PROPIAS
# ==========================================================
class ErrorDeAnalisis(ValueError):
    """Error atribuible a los datos de entrada; su mensaje se puede
    mostrar al usuario. Hereda de ValueError por compatibilidad."""


class MetodoNoImplementado(ErrorDeAnalisis):
    """Funcionalidad expuesta pero todavía no implementada (HTTP 501)."""


# ==========================================================
# PROPIEDADES DE LOS AMINOÁCIDOS
# ==========================================================
PROPIEDADES_AMINOACIDOS = {
    "A": "no polar",
    "V": "no polar",
    "I": "no polar",
    "L": "no polar",
    "M": "no polar",
    "F": "no polar",
    "W": "no polar",
    "S": "polar sin carga",
    "T": "polar sin carga",
    "N": "polar sin carga",
    "Q": "polar sin carga",
    "Y": "polar sin carga",
    "D": "ácido",
    "E": "ácido",
    "K": "básico",
    "R": "básico",
    "H": "básico",
    "C": "especial: cisteína",
    "G": "especial: glicina",
    "P": "especial: prolina"
}

NOMBRES_AMINOACIDOS = {
    "A": "Alanina",
    "R": "Arginina",
    "N": "Asparagina",
    "D": "Aspartato",
    "C": "Cisteína",
    "Q": "Glutamina",
    "E": "Glutamato",
    "G": "Glicina",
    "H": "Histidina",
    "I": "Isoleucina",
    "L": "Leucina",
    "K": "Lisina",
    "M": "Metionina",
    "F": "Fenilalanina",
    "P": "Prolina",
    "S": "Serina",
    "T": "Treonina",
    "W": "Triptófano",
    "Y": "Tirosina",
    "V": "Valina",
    "*": "Codón de parada",
    "X": "Aminoácido desconocido"
}

# Descriptores bioquímicos cualitativos. La carga se refiere
# aproximadamente a pH fisiológico; son categorías orientativas.
DETALLES_AMINOACIDOS = {
    "A": {"nombre": "Alanina", "codigo_tres_letras": "Ala", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "hidrofóbica", "grupo_quimico": "alifático"},
    "R": {"nombre": "Arginina", "codigo_tres_letras": "Arg", "polaridad": "polar", "carga": "positiva", "hidrofobicidad": "hidrofílica", "grupo_quimico": "básico"},
    "N": {"nombre": "Asparagina", "codigo_tres_letras": "Asn", "polaridad": "polar", "carga": "neutra", "hidrofobicidad": "hidrofílica", "grupo_quimico": "amida"},
    "D": {"nombre": "Aspartato", "codigo_tres_letras": "Asp", "polaridad": "polar", "carga": "negativa", "hidrofobicidad": "hidrofílica", "grupo_quimico": "ácido"},
    "C": {"nombre": "Cisteína", "codigo_tres_letras": "Cys", "polaridad": "polar débil", "carga": "neutra", "hidrofobicidad": "moderadamente hidrofóbica", "grupo_quimico": "azufrado; puede formar puentes disulfuro"},
    "Q": {"nombre": "Glutamina", "codigo_tres_letras": "Gln", "polaridad": "polar", "carga": "neutra", "hidrofobicidad": "hidrofílica", "grupo_quimico": "amida"},
    "E": {"nombre": "Glutamato", "codigo_tres_letras": "Glu", "polaridad": "polar", "carga": "negativa", "hidrofobicidad": "hidrofílica", "grupo_quimico": "ácido"},
    "G": {"nombre": "Glicina", "codigo_tres_letras": "Gly", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "débilmente hidrofóbica", "grupo_quimico": "alifático; cadena lateral mínima"},
    "H": {"nombre": "Histidina", "codigo_tres_letras": "His", "polaridad": "polar", "carga": "variable; puede ser positiva", "hidrofobicidad": "hidrofílica", "grupo_quimico": "básico; aromático"},
    "I": {"nombre": "Isoleucina", "codigo_tres_letras": "Ile", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "hidrofóbica", "grupo_quimico": "alifático"},
    "L": {"nombre": "Leucina", "codigo_tres_letras": "Leu", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "hidrofóbica", "grupo_quimico": "alifático"},
    "K": {"nombre": "Lisina", "codigo_tres_letras": "Lys", "polaridad": "polar", "carga": "positiva", "hidrofobicidad": "hidrofílica", "grupo_quimico": "básico"},
    "M": {"nombre": "Metionina", "codigo_tres_letras": "Met", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "hidrofóbica", "grupo_quimico": "azufrado"},
    "F": {"nombre": "Fenilalanina", "codigo_tres_letras": "Phe", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "hidrofóbica", "grupo_quimico": "aromático"},
    "P": {"nombre": "Prolina", "codigo_tres_letras": "Pro", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "hidrofóbica", "grupo_quimico": "iminoácido; restringe la estructura"},
    "S": {"nombre": "Serina", "codigo_tres_letras": "Ser", "polaridad": "polar", "carga": "neutra", "hidrofobicidad": "hidrofílica", "grupo_quimico": "hidroxilado"},
    "T": {"nombre": "Treonina", "codigo_tres_letras": "Thr", "polaridad": "polar", "carga": "neutra", "hidrofobicidad": "hidrofílica", "grupo_quimico": "hidroxilado"},
    "W": {"nombre": "Triptófano", "codigo_tres_letras": "Trp", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "hidrofóbica", "grupo_quimico": "aromático"},
    "Y": {"nombre": "Tirosina", "codigo_tres_letras": "Tyr", "polaridad": "polar", "carga": "neutra", "hidrofobicidad": "moderadamente hidrofóbica", "grupo_quimico": "aromático; hidroxilado"},
    "V": {"nombre": "Valina", "codigo_tres_letras": "Val", "polaridad": "no polar", "carga": "neutra", "hidrofobicidad": "hidrofóbica", "grupo_quimico": "alifático"},
    "*": {"nombre": "Codón de parada", "codigo_tres_letras": "Ter", "polaridad": "no aplica", "carga": "no aplica", "hidrofobicidad": "no aplica", "grupo_quimico": "señal de terminación"},
    "X": {"nombre": "Aminoácido desconocido", "codigo_tres_letras": "Xaa", "polaridad": "desconocida", "carga": "desconocida", "hidrofobicidad": "desconocida", "grupo_quimico": "no determinado"}
}


def describir_aminoacido(codigo):
    """Devuelve el descriptor bioquímico de un aminoácido."""
    if not codigo:
        return None
    detalle = DETALLES_AMINOACIDOS.get(codigo, {
        "nombre": NOMBRES_AMINOACIDOS.get(codigo, "No determinado"),
        "codigo_tres_letras": codigo,
        "polaridad": "desconocida",
        "carga": "desconocida",
        "hidrofobicidad": "desconocida",
        "grupo_quimico": "no determinado"
    })
    return {"codigo_una_letra": codigo, **detalle}


def catalogo_aminoacidos():
    """Diccionario con todos los descriptores, enviado una sola vez."""
    return {
        codigo: describir_aminoacido(codigo)
        for codigo in DETALLES_AMINOACIDOS
    }


def puntuacion_blosum62(amino_a, amino_b):
    """Puntuación BLOSUM62 de un cambio; None si no está disponible."""
    try:
        return int(MATRIZ_BLOSUM62[amino_a, amino_b])
    except (KeyError, IndexError, ValueError, TypeError):
        return None


def interpretar_consecuencia(consecuencia):
    """Explicación orientativa; no equivale a predicción clínica."""
    interpretaciones = {
        "sinonima": "El codón cambia, pero el aminoácido se conserva. La secuencia proteica traducida no cambia en esta posición.",
        "missense_conservadora": "Cambia el aminoácido, pero la clasificación fisicoquímica general es similar. Esto no demuestra que el cambio sea inocuo.",
        "missense_radical": "Cambia el aminoácido y también sus propiedades fisicoquímicas generales. Podría modificar interacciones o estructura, pero no permite concluir por sí solo un efecto funcional.",
        "nonsense": "Aparece un codón STOP donde antes había un aminoácido. Puede producir una proteína truncada.",
        "perdida_stop": "Se pierde el codón STOP y la traducción podría prolongarse hasta encontrar otra señal de terminación.",
        "no_clasificable": "No se puede determinar con precisión el cambio debido a nucleótidos o codones ambiguos.",
        "frameshift": "La inserción o deleción desplaza el marco de lectura y puede cambiar muchos aminoácidos posteriores.",
        "afectado_por_frameshift": "Este cambio está dentro de una región cuyo marco de lectura está desplazado; no debe interpretarse como una missense aislada.",
        "stop_prematuro_en_frameshift": "Se observa un STOP dentro de una región afectada por frameshift; puede truncar la proteína.",
        "posterior_a_stop_prematuro": "La diferencia está después de un STOP prematuro en una de las secuencias y su interpretación posicional es limitada.",
        "insercion_aminoacidos": "La proteína de muestra contiene uno o más aminoácidos adicionales.",
        "delecion_aminoacidos": "La proteína de muestra ha perdido uno o más aminoácidos respecto a la referencia.",
        "restauracion_marco": "Un evento posterior compensa el desplazamiento acumulado y restaura la fase del marco; la región previa puede seguir alterada.",
        "indel_sin_frameshift": "La inserción o deleción conserva el marco de lectura, aunque puede añadir o eliminar aminoácidos."
    }
    return interpretaciones.get(
        consecuencia,
        "Se detectó una diferencia proteica que requiere interpretación adicional."
    )


# ==========================================================
# VALIDACIÓN Y LIMPIEZA DE SECUENCIAS
# ==========================================================
def limpiar_secuencia(secuencia: str, nombre: str) -> str:
    """
    Limpia una secuencia de ADN.
    Permite secuencias FASTA o texto simple.
    Acepta códigos IUPAC de nucleótidos.
    Convierte U en T para el procesamiento.
    """
    if not isinstance(secuencia, str):
        raise ErrorDeAnalisis(f"La secuencia {nombre} debe ser un texto.")

    lineas = secuencia.strip().splitlines()
    if not lineas:
        raise ErrorDeAnalisis(f"La secuencia {nombre} está vacía.")

    encabezados = [
        linea for linea in lineas
        if linea.strip().startswith(">")
    ]
    if len(encabezados) > 1:
        raise ErrorDeAnalisis(
            f"La secuencia {nombre} contiene varios "
            "registros FASTA. Introduce solamente uno."
        )

    lineas_secuencia = [
        linea for linea in lineas
        if not linea.strip().startswith(">")
    ]
    resultado = "".join(lineas_secuencia)
    resultado = re.sub(r"\s+", "", resultado)
    resultado = resultado.upper()
    resultado = resultado.replace("U", "T")

    if not resultado:
        raise ErrorDeAnalisis(
            f"La secuencia {nombre} no contiene nucleótidos."
        )

    caracteres_invalidos = sorted(set(resultado) - ALFABETO_VALIDO)
    if caracteres_invalidos:
        raise ErrorDeAnalisis(
            f"La secuencia {nombre} contiene caracteres "
            f"no válidos: {', '.join(caracteres_invalidos)}."
        )

    if len(resultado) > LONGITUD_MAXIMA:
        raise ErrorDeAnalisis(
            f"La secuencia {nombre} supera el máximo permitido "
            f"de {LONGITUD_MAXIMA} nucleótidos."
        )

    return resultado


# ==========================================================
# ALINEADORES
# ==========================================================
def crear_alineador():
    """Alineador global de ADN."""
    alineador = PairwiseAligner()
    alineador.mode = "global"
    alineador.match_score = PUNTUACION_COINCIDENCIA
    alineador.mismatch_score = PUNTUACION_DISCORDANCIA
    alineador.open_gap_score = PENALIZACION_APERTURA_GAP
    alineador.extend_gap_score = PENALIZACION_EXTENSION_GAP
    return alineador


def crear_alineador_proteico():
    """Alineador global de proteínas con BLOSUM62."""
    alineador = PairwiseAligner()
    alineador.mode = "global"
    alineador.substitution_matrix = MATRIZ_BLOSUM62
    alineador.open_gap_score = PROTEINA_APERTURA_GAP
    alineador.extend_gap_score = PROTEINA_EXTENSION_GAP
    return alineador


def primer_alineamiento(alineador, secuencia_a, secuencia_b, descripcion):
    """
    Obtiene el primer alineamiento óptimo sin usar len(), que puede
    desbordarse con secuencias repetitivas (muchos alineamientos óptimos).
    """
    try:
        return next(iter(alineador.align(secuencia_a, secuencia_b)))
    except StopIteration:
        raise ErrorDeAnalisis(
            f"No fue posible realizar el alineamiento de {descripcion}."
        )


# ==========================================================
# DETECCIÓN DE SUSTITUCIONES
# ==========================================================
def detectar_sustituciones(
    referencia,
    muestra,
    inicio_ref,
    inicio_muestra
):
    variantes = []
    i = 0
    while i < len(referencia):
        if referencia[i] == muestra[i]:
            i += 1
            continue
        inicio = i
        while (
            i < len(referencia)
            and referencia[i] != muestra[i]
        ):
            i += 1
        ref = referencia[inicio:i]
        alt = muestra[inicio:i]
        variantes.append({
            "tipo": "sustitucion",
            "posicion_inicio": inicio_ref + inicio + 1,
            "posicion_fin": inicio_ref + i,
            "posicion_muestra": inicio_muestra + inicio + 1,
            "referencia": ref,
            "alternativa": alt,
            "longitud": len(ref)
        })
    return variantes


# ==========================================================
# CONVERSIÓN DEL ALINEAMIENTO EN VARIANTES
# ==========================================================
def obtener_variantes(referencia, muestra, alineamiento):
    variantes = []
    coordenadas = alineamiento.coordinates

    for i in range(coordenadas.shape[1] - 1):
        ref_inicio = int(coordenadas[0, i])
        ref_fin = int(coordenadas[0, i + 1])
        muestra_inicio = int(coordenadas[1, i])
        muestra_fin = int(coordenadas[1, i + 1])

        if ref_fin > ref_inicio and muestra_fin > muestra_inicio:
            variantes.extend(
                detectar_sustituciones(
                    referencia[ref_inicio:ref_fin],
                    muestra[muestra_inicio:muestra_fin],
                    ref_inicio,
                    muestra_inicio
                )
            )
        elif ref_fin > ref_inicio:
            fragmento_eliminado = referencia[ref_inicio:ref_fin]
            variantes.append({
                "tipo": "delecion",
                "posicion_inicio": ref_inicio + 1,
                "posicion_fin": ref_fin,
                "posicion_muestra": muestra_inicio + 1,
                "referencia": fragmento_eliminado,
                "alternativa": "",
                "longitud": len(fragmento_eliminado)
            })
        elif muestra_fin > muestra_inicio:
            fragmento_insertado = muestra[muestra_inicio:muestra_fin]
            variantes.append({
                "tipo": "insercion",
                # Base de referencia ANTERIOR a la inserción (0 si es al inicio).
                "posicion_inicio": ref_inicio,
                "posicion_fin": ref_inicio,
                "posicion_muestra": muestra_inicio + 1,
                "referencia": "",
                "alternativa": fragmento_insertado,
                "longitud": len(fragmento_insertado)
            })
    return variantes


# ==========================================================
# CONSTRUCCIÓN DEL ALINEAMIENTO VISUAL
# ==========================================================
def construir_alineamiento(referencia, muestra, alineamiento):
    coordenadas = alineamiento.coordinates
    referencia_alineada = []
    muestra_alineada = []

    for i in range(coordenadas.shape[1] - 1):
        ref_inicio = int(coordenadas[0, i])
        ref_fin = int(coordenadas[0, i + 1])
        muestra_inicio = int(coordenadas[1, i])
        muestra_fin = int(coordenadas[1, i + 1])

        fragmento_ref = referencia[ref_inicio:ref_fin]
        fragmento_muestra = muestra[muestra_inicio:muestra_fin]

        if ref_fin > ref_inicio and muestra_fin > muestra_inicio:
            referencia_alineada.append(fragmento_ref)
            muestra_alineada.append(fragmento_muestra)
        elif ref_fin > ref_inicio:
            referencia_alineada.append(fragmento_ref)
            muestra_alineada.append("-" * len(fragmento_ref))
        elif muestra_fin > muestra_inicio:
            referencia_alineada.append("-" * len(fragmento_muestra))
            muestra_alineada.append(fragmento_muestra)

    return "".join(referencia_alineada), "".join(muestra_alineada)


def construir_alineamiento_proteico(proteina_ref, proteina_muestra, indices):
    """Alineamiento proteico con guiones, a partir de alineamiento.indices."""
    ref, muestra, marcas = [], [], []
    for columna in range(indices.shape[1]):
        i = int(indices[0, columna])
        j = int(indices[1, columna])
        a = proteina_ref[i] if i >= 0 else "-"
        b = proteina_muestra[j] if j >= 0 else "-"
        ref.append(a)
        muestra.append(b)
        marcas.append("|" if a == b and a != "-" else " ")
    return {
        "referencia": "".join(ref),
        "muestra": "".join(muestra),
        "marcas": "".join(marcas)
    }


# ==========================================================
# EXTRAER LA CDS DE LA SECUENCIA EXPERIMENTAL
# ==========================================================
def extraer_regiones_muestra(
    referencia_alineada,
    muestra_alineada,
    inicio,
    fin
):
    """
    Recorre el alineamiento y devuelve dos tramos de la muestra:
    - dentro: lo alineado con la CDS de la referencia [inicio, fin),
      incluyendo inserciones dentro de la CDS y en su límite inicial.
    - resto: todo lo que la muestra tiene a partir del final de la CDS
      de referencia (incluidas inserciones en ese límite).
    """
    dentro = []
    resto = []
    posicion_referencia = 0

    for base_ref, base_muestra in zip(referencia_alineada, muestra_alineada):
        if base_ref == "-":
            # Inserción respecto a la referencia.
            if base_muestra != "-":
                if inicio <= posicion_referencia < fin:
                    dentro.append(base_muestra)
                elif posicion_referencia >= fin:
                    resto.append(base_muestra)
            continue

        if inicio <= posicion_referencia < fin:
            if base_muestra != "-":
                dentro.append(base_muestra)
        elif posicion_referencia >= fin:
            if base_muestra != "-":
                resto.append(base_muestra)
        posicion_referencia += 1

    return "".join(dentro), "".join(resto)


def cortar_en_primer_stop(secuencia):
    """
    Corta la secuencia en el primer codón STOP en marco (inclusive).
    Devuelve (secuencia_cortada, stop_encontrado).
    """
    for posicion in range(0, len(secuencia) - 2, 3):
        if secuencia[posicion:posicion + 3] in CODONES_STOP:
            return secuencia[:posicion + 3], True
    return secuencia, False


# ==========================================================
# IDENTIFICACIÓN DE LA CDS
# ==========================================================
def identificar_cds(
    referencia,
    metodo_cds,
    marco_lectura: Optional[int] = None,
    inicio_cds: Optional[int] = None,
    fin_cds: Optional[int] = None
):
    """
    Identifica la región codificante en la referencia.
    Coordenadas manuales: posiciones 1-based e inclusivas.
    Primer ATG: método aproximado.
    RefSeq: pendiente de integrar con anotaciones NCBI.
    """
    advertencias = []

    if metodo_cds == "refseq":
        raise MetodoNoImplementado(
            "La identificación CDS mediante RefSeq todavía "
            "no está disponible. Por ahora utiliza primer_atg o manual."
        )

    if metodo_cds == "primer_atg":
        inicio = referencia.find("ATG")
        if inicio == -1:
            raise ErrorDeAnalisis(
                "No se encontró un codón ATG en la referencia."
            )

        fin = None
        for posicion in range(inicio + 3, len(referencia) - 2, 3):
            if referencia[posicion:posicion + 3] in CODONES_STOP:
                fin = posicion + 3
                break

        if fin is None:
            fin = len(referencia)
            advertencias.append(
                "No se encontró un codón STOP en el marco "
                "de lectura identificado. La CDS se tomó "
                "hasta el final de la secuencia."
            )

        advertencias.append(
            "El primer ATG se utilizó como inicio aproximado. "
            "No necesariamente corresponde al inicio biológico "
            "real de la región codificante."
        )
        marco = 1

    elif metodo_cds == "manual":
        if inicio_cds is None or fin_cds is None:
            raise ErrorDeAnalisis("Debes indicar inicio_cds y fin_cds.")
        if marco_lectura not in (1, 2, 3):
            raise ErrorDeAnalisis("El marco de lectura debe ser 1, 2 o 3.")
        if inicio_cds < 1 or fin_cds > len(referencia):
            raise ErrorDeAnalisis(
                "Las coordenadas CDS están fuera de los "
                "límites de la secuencia de referencia."
            )
        if fin_cds < inicio_cds:
            raise ErrorDeAnalisis(
                "La coordenada final debe ser mayor o igual "
                "que la inicial."
            )
        # El marco desplaza el primer codón respecto a inicio_cds.
        inicio = inicio_cds - 1 + (marco_lectura - 1)
        fin = fin_cds
        marco = marco_lectura
    else:
        raise ErrorDeAnalisis("Método CDS no reconocido.")

    cds = referencia[inicio:fin]
    if len(cds) < 3:
        raise ErrorDeAnalisis(
            "La región CDS debe contener al menos tres nucleótidos."
        )

    longitud_util = len(cds) - (len(cds) % 3)
    ultimo_codon = cds[longitud_util - 3:longitud_util]
    termina_en_stop = ultimo_codon in CODONES_STOP

    if len(cds) % 3 != 0:
        advertencias.append(
            "La longitud de la CDS no es múltiplo de tres. "
            "Los nucleótidos finales incompletos no se "
            "traducirán como un codón."
        )

    if metodo_cds == "manual":
        if not cds.startswith("ATG"):
            advertencias.append(
                "La CDS definida manualmente no comienza con ATG."
            )
        if not termina_en_stop:
            advertencias.append(
                "La CDS definida manualmente no termina en un codón STOP. "
                "La muestra se compara solo dentro de las coordenadas "
                "indicadas."
            )

    return {
        "inicio": inicio,
        "fin": fin,
        "marco_lectura": marco,
        "secuencia": cds,
        "termina_en_stop": termina_en_stop,
        "advertencias": advertencias
    }


# ==========================================================
# TRADUCCIÓN DE ADN A PROTEÍNA
# ==========================================================
def traducir_secuencia(secuencia):
    """
    Traduce únicamente codones completos.
    Los codones ambiguos pueden traducirse como X.
    """
    longitud_util = len(secuencia) - (len(secuencia) % 3)
    secuencia_completa = secuencia[:longitud_util]
    if not secuencia_completa:
        return ""
    return str(Seq(secuencia_completa).translate(to_stop=False))


def dividir_codones(secuencia):
    return [secuencia[i:i + 3] for i in range(0, len(secuencia) - 2, 3)]


# ==========================================================
# CLASIFICACIÓN DE CONSECUENCIAS PROTEICAS
# ==========================================================

def clasificar_consecuencia(codon_ref, codon_alt):
    amino_ref = str(Seq(codon_ref).translate())
    amino_alt = str(Seq(codon_alt).translate())

    if amino_ref == "X" or amino_alt == "X":
        consecuencia = "no_clasificable"
        descripcion = (
            "No se puede determinar con certeza la consecuencia "
            "debido a un codón ambiguo."
        )

    elif amino_ref == amino_alt:
        consecuencia = "sinonima"
        descripcion = "El codón cambia, pero conserva el aminoácido."

    elif amino_alt == "*":
        consecuencia = "nonsense"
        descripcion = (
            "Aparece un codón de parada donde antes había un aminoácido."
        )

    elif amino_ref == "*":
        consecuencia = "perdida_stop"
        descripcion = "Se pierde un codón de parada."

    elif PROPIEDADES_AMINOACIDOS.get(amino_ref) == PROPIEDADES_AMINOACIDOS.get(amino_alt):
        consecuencia = "missense_conservadora"
        descripcion = (
            "El aminoácido cambia, pero ambos pertenecen al mismo "
            "grupo fisicoquímico general."
        )

    else:
        consecuencia = "missense_radical"
        descripcion = (
            "El aminoácido cambia a otro con un grupo "
            "fisicoquímico general diferente."
        )

    return {
        "consecuencia": consecuencia,
        "descripcion": descripcion,
        "aminoacido_referencia": amino_ref,
        "aminoacido_alternativo": amino_alt,
        "propiedades_conservadas": (
            PROPIEDADES_AMINOACIDOS.get(amino_ref) == PROPIEDADES_AMINOACIDOS.get(amino_alt)
            if amino_ref not in ("*", "X") and amino_alt not in ("*", "X")
            else None
        ),
        "cambio_en_aminoacido": amino_ref != amino_alt,
        "puntuacion_blosum62": puntuacion_blosum62(amino_ref, amino_alt)
    }



# ==========================================================
# NORMALIZACIÓN DE LAS DIFERENCIAS (forma única para el frontend)
# ==========================================================
CAMPOS_DIFERENCIA = (
    "tipo_registro",              # "codon" | "bloque" | "evento"
    "posicion_codon",
    "posicion_codon_referencia",
    "posicion_codon_muestra",
    "codon_referencia",
    "codon_alternativo",
    "aminoacido_referencia",
    "aminoacido_alternativo",
    "aminoacidos_referencia",
    "aminoacidos_alternativos",
    "longitud_aminoacidos",
    "posicion_nucleotido_cds",
    "tipo_variante",
    "longitud",
    "puntuacion_blosum62",
    "propiedades_conservadas",
    "cambio_en_aminoacido",
    "interpretacion",
    "nombre_aminoacido_referencia",
    "nombre_aminoacido_alternativo",
    "propiedad_referencia",
    "propiedad_alternativa",
    "detalle_aminoacido_referencia",
    "detalle_aminoacido_alternativo",
)


def crear_diferencia(consecuencia, descripcion, **campos):
    """Crea una diferencia con TODAS las claves presentes (null si no aplica)."""
    diferencia = {clave: None for clave in CAMPOS_DIFERENCIA}
    diferencia["cambios_nucleotidos"] = []
    diferencia.update(campos)
    diferencia["consecuencia"] = consecuencia
    diferencia["descripcion"] = descripcion
    return diferencia


def enriquecer_diferencia(diferencia):
    """Completa interpretación y descriptores de aminoácidos."""
    if diferencia.get("interpretacion") is None:
        diferencia["interpretacion"] = interpretar_consecuencia(
            diferencia["consecuencia"]
        )

    for lado, sufijo in (("referencia", "referencia"), ("alternativo", "alternativa")):
        amino = diferencia.get(f"aminoacido_{lado}")
        if amino is None:
            continue
        if diferencia.get(f"nombre_aminoacido_{lado}") is None:
            diferencia[f"nombre_aminoacido_{lado}"] = NOMBRES_AMINOACIDOS.get(amino, amino)
        if diferencia.get(f"propiedad_{sufijo}") is None:
            diferencia[f"propiedad_{sufijo}"] = PROPIEDADES_AMINOACIDOS.get(amino)
        if diferencia.get(f"detalle_aminoacido_{lado}") is None:
            diferencia[f"detalle_aminoacido_{lado}"] = describir_aminoacido(amino)

    # Las claves plurales siempre existen como texto cuando hay residuos.
    if diferencia.get("aminoacidos_referencia") is None and diferencia.get("aminoacido_referencia") is not None:
        diferencia["aminoacidos_referencia"] = diferencia["aminoacido_referencia"]
    if diferencia.get("aminoacidos_alternativos") is None and diferencia.get("aminoacido_alternativo") is not None:
        diferencia["aminoacidos_alternativos"] = diferencia["aminoacido_alternativo"]

    return diferencia


def clave_orden_diferencia(diferencia):
    posicion = diferencia.get("posicion_codon")
    es_evento = diferencia.get("tipo_registro") == "evento"
    return (
        posicion if posicion is not None else 10 ** 9,
        0 if es_evento else 1
    )


# ==========================================================
# VARIANTES EN LA CDS Y MARCO DE LECTURA
# ==========================================================
def obtener_variantes_en_cds(variantes, inicio, fin):
    """
    Filtra las variantes que afectan la CDS.
    Las coordenadas internas de la CDS utilizan índices desde cero
    y un intervalo [inicio, fin).
    Las posiciones de sustituciones y deleciones son 1-based.
    Las inserciones se ubican en límites entre nucleótidos.
    """
    resultado = []
    for variante in variantes:
        if variante["tipo"] == "insercion":
            posicion = variante["posicion_inicio"]
            afecta = inicio <= posicion < fin
        else:
            inicio_variante = variante["posicion_inicio"] - 1
            fin_variante = variante["posicion_fin"]
            afecta = inicio_variante < fin and fin_variante > inicio
        if afecta:
            resultado.append(variante)
    return resultado


def obtener_intervalos_frameshift(eventos):
    """
    Identifica los intervalos afectados por un desplazamiento
    del marco de lectura (desde el frameshift hasta su restauración).
    """
    inicio = None
    intervalos = []
    for evento in eventos:
        if evento["consecuencia"] == "frameshift" and inicio is None:
            inicio = evento["codon_afectado"]
        elif evento["consecuencia"] == "restauracion_marco" and inicio is not None:
            intervalos.append((inicio, evento["codon_afectado"]))
            inicio = None
    if inicio is not None:
        intervalos.append((inicio, None))
    return intervalos


def codon_en_intervalos_frameshift(posicion, intervalos):
    return any(
        posicion >= inicio and (fin is None or posicion <= fin)
        for inicio, fin in intervalos
    )


def analizar_marco_lectura(variantes, inicio_cds, fin_cds):
    """
    Evalúa el efecto acumulado de inserciones y deleciones
    sobre el marco de lectura dentro de la CDS.
    Las deleciones que cruzan los bordes se recortan al tramo
    que realmente cae dentro de la CDS.
    """
    eventos = []
    desplazamiento = 0
    indels = []

    for variante in obtener_variantes_en_cds(variantes, inicio_cds, fin_cds):
        if variante["tipo"] == "insercion":
            posicion_rel = variante["posicion_inicio"] - inicio_cds
            longitud_efectiva = variante["longitud"]
        elif variante["tipo"] == "delecion":
            inicio_del = variante["posicion_inicio"] - 1
            fin_del = variante["posicion_fin"]
            inicio_efectivo = max(inicio_del, inicio_cds)
            fin_efectivo = min(fin_del, fin_cds)
            longitud_efectiva = fin_efectivo - inicio_efectivo
            posicion_rel = inicio_efectivo - inicio_cds
            if longitud_efectiva <= 0:
                continue
        else:
            continue
        indels.append((max(0, posicion_rel), variante, longitud_efectiva))

    indels.sort(key=lambda item: (item[0], item[1]["tipo"]))

    marco_previo_alterado = False
    for posicion_rel, variante, longitud in indels:
        if variante["tipo"] == "insercion":
            desplazamiento += longitud
        else:
            desplazamiento -= longitud

        marco_actual_alterado = desplazamiento % 3 != 0

        if not marco_previo_alterado and marco_actual_alterado:
            consecuencia = "frameshift"
        elif marco_previo_alterado and not marco_actual_alterado:
            consecuencia = "restauracion_marco"
        elif marco_actual_alterado:
            consecuencia = "frameshift_mantenido"
        else:
            consecuencia = "indel_sin_frameshift"

        eventos.append({
            "tipo": variante["tipo"],
            "posicion": variante["posicion_inicio"],
            "posicion_relativa_cds": posicion_rel + 1,
            "longitud": longitud,
            "codon_afectado": posicion_rel // 3 + 1,
            "desplazamiento_acumulado": desplazamiento,
            "marco_alterado": marco_actual_alterado,
            "marco_restaurado": marco_previo_alterado and not marco_actual_alterado,
            "consecuencia": consecuencia
        })
        marco_previo_alterado = marco_actual_alterado

    return {
        "eventos": eventos,
        "desplazamiento_final": desplazamiento,
        "marco_final_alterado": desplazamiento % 3 != 0
    }


# ==========================================================
# COMPARACIÓN DE PROTEÍNAS Y CODONES
# ==========================================================
def comparar_proteinas(
    cds_referencia,
    cds_muestra,
    intervalos_frameshift=None,
    inicio_cds_ref=0,
    variantes_cds=None
):
    """
    Compara las proteínas mediante alineamiento global (BLOSUM62).
    - inicio_cds_ref: índice 0-based del inicio de la CDS en la referencia,
      usado para calcular las posiciones de ADN de cada cambio.
    - Las regiones con frameshift no se clasifican como missense.
    """
    intervalos_frameshift = intervalos_frameshift or []
    proteina_ref = traducir_secuencia(cds_referencia)
    proteina_muestra = traducir_secuencia(cds_muestra)

    if not proteina_ref or not proteina_muestra:
        raise ErrorDeAnalisis(
            "No fue posible traducir la CDS de la referencia o de la muestra."
        )

    codones_ref = dividir_codones(cds_referencia)
    codones_muestra = dividir_codones(cds_muestra)
    diferencias = []

    def esta_afectado(posicion_ref):
        if posicion_ref is None:
            return False
        return codon_en_intervalos_frameshift(posicion_ref, intervalos_frameshift)

    def obtener_codones(codones, indices_bloque):
        return [codones[i] for i in indices_bloque if 0 <= i < len(codones)]

    def registrar_stop(amino_ref, amino_alt):
        stop_ref = "*" in amino_ref
        stop_alt = "*" in amino_alt
        return stop_ref and not stop_alt, stop_alt and not stop_ref

    # ------------------------------------------------------
    # ALINEAMIENTO GLOBAL DE PROTEÍNAS
    # ------------------------------------------------------
    alineamiento = primer_alineamiento(
        crear_alineador_proteico(),
        proteina_ref,
        proteina_muestra,
        "las proteínas"
    )
    indices = alineamiento.indices
    alineamiento_proteico = construir_alineamiento_proteico(
        proteina_ref, proteina_muestra, indices
    )

    parada_prematura_ref = False
    parada_prematura_muestra = False
    columna = 0


    # ------------------------------------------------------
    # CASO ESPECIAL: STOP PREMATURO SIN INDELS NI FRAMESHIFT
    # ------------------------------------------------------
    hay_indels = any(
        variante.get("tipo") in ("insercion", "delecion")
        for variante in (variantes_cds or [])
    )

    indice_stop_muestra = next(
        (
            i for i, amino in enumerate(proteina_muestra)
            if amino == "*"
        ),
        None
    )

    stop_prematuro = (
        indice_stop_muestra is not None
        and indice_stop_muestra < len(proteina_ref) - 1
        and indice_stop_muestra < len(codones_ref)
        and indice_stop_muestra < len(codones_muestra)
        and codones_ref[indice_stop_muestra] not in CODONES_STOP
        and not hay_indels
        and not intervalos_frameshift
    )

    if stop_prematuro:
        # Compara codones en sus posiciones originales.
        # No interpreta los residuos posteriores al STOP
        # como deleciones de aminoácidos.

        for i in range(indice_stop_muestra + 1):
            codon_ref = codones_ref[i]
            codon_alt = codones_muestra[i]

            if codon_ref == codon_alt:
                continue

            clasificacion = clasificar_consecuencia(
                codon_ref,
                codon_alt
            )

            consecuencia = clasificacion.pop("consecuencia")
            descripcion = clasificacion.pop("descripcion")

            posicion_ref = i + 1

            campos = {
                "tipo_registro": "codon",
                "posicion_codon": posicion_ref,
                "posicion_codon_referencia": posicion_ref,
                "posicion_codon_muestra": posicion_ref,
                "codon_referencia": codon_ref,
                "codon_alternativo": codon_alt,
                "aminoacido_referencia": proteina_ref[i],
                "aminoacido_alternativo": proteina_muestra[i],
                **clasificacion
            }

            cambios_nucleotidos = [
                {
                    "posicion": inicio_cds_ref + i * 3 + k + 1,
                    "posicion_cds": i * 3 + k + 1,
                    "referencia": base_ref,
                    "alternativa": base_alt
                }
                for k, (base_ref, base_alt) in enumerate(
                    zip(codon_ref, codon_alt)
                )
                if base_ref != base_alt
            ]

            diferencia = crear_diferencia(
                consecuencia,
                descripcion,
                **campos
            )

            diferencia["cambios_nucleotidos"] = cambios_nucleotidos
            diferencias.append(diferencia)

        # Evita que el alineamiento proteico posterior
        # interprete los aminoácidos truncados como deleciones.
        columna = indices.shape[1]


    while columna < indices.shape[1]:
        indice_ref = int(indices[0, columna])
        indice_alt = int(indices[1, columna])

        # --------------------------------------------------
        # CASO 1: INSERCIÓN O DELECIÓN DE AMINOÁCIDOS
        # --------------------------------------------------
        if indice_ref == -1 or indice_alt == -1:
            es_insercion = indice_ref == -1
            indices_ref_bloque = []
            indices_alt_bloque = []

            while columna < indices.shape[1]:
                ref_actual = int(indices[0, columna])
                alt_actual = int(indices[1, columna])
                mismo_gap = (ref_actual == -1) if es_insercion else (alt_actual == -1)
                if not mismo_gap:
                    break
                if ref_actual >= 0:
                    indices_ref_bloque.append(ref_actual)
                if alt_actual >= 0:
                    indices_alt_bloque.append(alt_actual)
                columna += 1

            amino_ref = "".join(proteina_ref[i] for i in indices_ref_bloque)
            amino_alt = "".join(proteina_muestra[i] for i in indices_alt_bloque)
            codones_bloque_ref = obtener_codones(codones_ref, indices_ref_bloque)
            codones_bloque_alt = obtener_codones(codones_muestra, indices_alt_bloque)

            if indices_ref_bloque:
                posiciones_ref = [i + 1 for i in indices_ref_bloque]
                afectado = any(esta_afectado(p) for p in posiciones_ref)
                posicion_ref = posiciones_ref[0]
            else:
                # Inserción: codón de referencia inmediatamente anterior.
                anterior = None
                for k in range(columna - len(indices_alt_bloque) - 1, -1, -1):
                    candidato = int(indices[0, k])
                    if candidato >= 0:
                        anterior = candidato
                        break
                posicion_ref = anterior + 1 if anterior is not None else 1
                afectado = esta_afectado(posicion_ref)

            posicion_alt = indices_alt_bloque[0] + 1 if indices_alt_bloque else None
            nuevo_stop_ref, nuevo_stop_alt = registrar_stop(amino_ref, amino_alt)

            if afectado:
                if nuevo_stop_alt:
                    consecuencia = "stop_prematuro_en_frameshift"
                    descripcion = (
                        "Se detecta un codón STOP dentro de una región "
                        "afectada por frameshift. Su aparición se informa "
                        "sin clasificarla como una sustitución independiente."
                    )
                else:
                    consecuencia = "afectado_por_frameshift"
                    descripcion = (
                        "La diferencia pertenece a una región afectada "
                        "por desplazamiento del marco de lectura."
                    )
            elif parada_prematura_ref or parada_prematura_muestra:
                consecuencia = "posterior_a_stop_prematuro"
                descripcion = (
                    "La diferencia se encuentra después de una parada "
                    "prematura en una de las proteínas."
                )
            elif es_insercion:
                consecuencia = "insercion_aminoacidos"
                descripcion = (
                    "Se identifica una inserción de uno o más "
                    "aminoácidos en la proteína de muestra."
                )
            else:
                consecuencia = "delecion_aminoacidos"
                descripcion = (
                    "Se identifica una deleción de uno o más aminoácidos "
                    "respecto a la proteína de referencia."
                )

            diferencias.append(crear_diferencia(
                consecuencia,
                descripcion,
                tipo_registro="bloque",
                posicion_codon=posicion_ref,
                posicion_codon_referencia=posicion_ref,
                posicion_codon_muestra=posicion_alt,
                codon_referencia="".join(codones_bloque_ref) or None,
                codon_alternativo="".join(codones_bloque_alt) or None,
                aminoacidos_referencia=amino_ref,
                aminoacidos_alternativos=amino_alt,
                longitud_aminoacidos=max(len(amino_ref), len(amino_alt))
            ))

            if nuevo_stop_ref:
                parada_prematura_ref = True
            if nuevo_stop_alt:
                parada_prematura_muestra = True
            continue

        # --------------------------------------------------
        # CASO 2: AMBAS PROTEÍNAS TIENEN AMINOÁCIDO
        # --------------------------------------------------
        amino_ref = proteina_ref[indice_ref]
        amino_alt = proteina_muestra[indice_alt]
        codon_ref = codones_ref[indice_ref] if indice_ref < len(codones_ref) else None
        codon_alt = codones_muestra[indice_alt] if indice_alt < len(codones_muestra) else None
        posicion_ref = indice_ref + 1
        posicion_alt = indice_alt + 1
        afectado = esta_afectado(posicion_ref)
        nuevo_stop_ref, nuevo_stop_alt = registrar_stop(amino_ref, amino_alt)

        campos_comunes = dict(
            tipo_registro="codon",
            posicion_codon=posicion_ref,
            posicion_codon_referencia=posicion_ref,
            posicion_codon_muestra=posicion_alt,
            codon_referencia=codon_ref,
            codon_alternativo=codon_alt,
            aminoacido_referencia=amino_ref,
            aminoacido_alternativo=amino_alt
        )

        if afectado:
            if nuevo_stop_alt:
                diferencias.append(crear_diferencia(
                    "stop_prematuro_en_frameshift",
                    "Se detecta un codón STOP dentro de una región "
                    "afectada por frameshift.",
                    **campos_comunes
                ))
            elif amino_ref != amino_alt:
                diferencias.append(crear_diferencia(
                    "afectado_por_frameshift",
                    "El aminoácido pertenece a una región afectada por "
                    "desplazamiento del marco de lectura. No se clasifica "
                    "como missense independiente.",
                    **campos_comunes
                ))

        elif parada_prematura_ref or parada_prematura_muestra:
            if amino_ref != amino_alt:
                diferencias.append(crear_diferencia(
                    "posterior_a_stop_prematuro",
                    "La diferencia se encuentra después de una parada "
                    "prematura en una de las proteínas.",
                    **campos_comunes
                ))

        elif codon_ref is not None and codon_alt is not None and codon_ref != codon_alt:
            clasificacion = clasificar_consecuencia(codon_ref, codon_alt)
            consecuencia = clasificacion.pop("consecuencia")
            descripcion = clasificacion.pop("descripcion")

            cambios_nucleotidos = [
                {
                    "posicion": inicio_cds_ref + indice_ref * 3 + k + 1,  # 1-based en la referencia
                    "posicion_cds": indice_ref * 3 + k + 1,               # 1-based desde el inicio de la CDS
                    "referencia": base_ref,
                    "alternativa": base_alt
                }
                for k, (base_ref, base_alt) in enumerate(zip(codon_ref, codon_alt))
                if base_ref != base_alt
            ]

            campos = {**campos_comunes, **clasificacion}
            diferencia = crear_diferencia(consecuencia, descripcion, **campos)
            diferencia["cambios_nucleotidos"] = cambios_nucleotidos
            diferencias.append(diferencia)

        if nuevo_stop_ref:
            parada_prematura_ref = True
        if nuevo_stop_alt:
            parada_prematura_muestra = True
        columna += 1

    for diferencia in diferencias:
        enriquecer_diferencia(diferencia)

    return {
        "proteina_referencia": proteina_ref,
        "proteina_muestra": proteina_muestra,
        "longitud_proteina_referencia": len(proteina_ref),
        "longitud_proteina_muestra": len(proteina_muestra),
        "hay_cambio_en_secuencia_proteica": proteina_ref != proteina_muestra,
        "alineamiento_proteico": alineamiento_proteico,
        "diferencias": diferencias,
        "catalogo_aminoacidos": catalogo_aminoacidos(),
        "parametros_alineamiento_proteico": {
            "matriz": "BLOSUM62",
            "apertura_gap": PROTEINA_APERTURA_GAP,
            "extension_gap": PROTEINA_EXTENSION_GAP
        },
        "nota_interpretacion": (
            "Las propiedades fisicoquímicas y categorías conservadora/radical "
            "son descriptores orientativos. No predicen por sí solas la función, "
            "patogenicidad ni benignidad de una variante."
        )
    }


# ==========================================================
# ANÁLISIS AVANZADO
# ==========================================================
def analizar_consecuencias(
    referencia,
    muestra,
    variantes,
    ref_alineada,
    muestra_alineada,
    metodo_cds,
    marco_lectura: Optional[int] = None,
    inicio_cds: Optional[int] = None,
    fin_cds: Optional[int] = None
):
    cds_ref = identificar_cds(
        referencia=referencia,
        metodo_cds=metodo_cds,
        marco_lectura=marco_lectura,
        inicio_cds=inicio_cds,
        fin_cds=fin_cds
    )

    advertencias = list(cds_ref["advertencias"])

    # ------------------------------------------------------
    # CDS DE LA MUESTRA
    # ------------------------------------------------------
    dentro, resto = extraer_regiones_muestra(
        ref_alineada,
        muestra_alineada,
        cds_ref["inicio"],
        cds_ref["fin"]
    )

    if cds_ref["termina_en_stop"]:
        # Se traduce la muestra hasta su primer STOP en marco, aunque
        # esté más allá de la coordenada final de la referencia.
        cds_muestra, stop_encontrado = cortar_en_primer_stop(dentro + resto)
        if not stop_encontrado:
            advertencias.append(
                "No se encontró un codón STOP en marco en la muestra. "
                "La traducción se tomó hasta el final de la secuencia."
            )
        elif len(cds_muestra) > len(dentro):
            advertencias.append(
                "La traducción de la muestra continúa más allá del final "
                "de la CDS de referencia hasta encontrar su primer STOP "
                "en marco."
            )
    else:
        cds_muestra = dentro

    if not cds_muestra:
        raise ErrorDeAnalisis(
            "No fue posible recuperar la región CDS "
            "correspondiente en la secuencia de muestra."
        )

    # ------------------------------------------------------
    # VARIANTES Y MARCO DE LECTURA
    # ------------------------------------------------------
    variantes_cds = obtener_variantes_en_cds(
        variantes, cds_ref["inicio"], cds_ref["fin"]
    )
    marco = analizar_marco_lectura(
        variantes_cds, cds_ref["inicio"], cds_ref["fin"]
    )
    intervalos_frameshift = obtener_intervalos_frameshift(marco["eventos"])

    # ------------------------------------------------------
    # COMPARAR PROTEÍNAS
    # ------------------------------------------------------
    comparacion = comparar_proteinas(
        cds_ref["secuencia"],
        cds_muestra,
        intervalos_frameshift=intervalos_frameshift,
        inicio_cds_ref=cds_ref["inicio"],
        variantes_cds=variantes_cds
    )

    if "*" in comparacion["proteina_referencia"][:-1]:
        advertencias.append(
            "La CDS de referencia contiene un codón STOP interno. "
            "Revisa las coordenadas o el marco de lectura."
        )

    # ------------------------------------------------------
    # EVENTOS DE FRAMESHIFT Y RESTAURACIÓN
    # ------------------------------------------------------
    textos_evento = {
        "frameshift": (
            "Una inserción o deleción cambia el marco de lectura "
            "a partir de esta región."
        ),
        "restauracion_marco": (
            "Una variante posterior compensa el desplazamiento acumulado "
            "y restaura la fase del marco de lectura. La correspondencia "
            "de aminoácidos posterior debe interpretarse considerando el "
            "alineamiento proteico."
        )
    }
    for evento in marco["eventos"]:
        if evento["consecuencia"] in textos_evento:
            diferencia = crear_diferencia(
                evento["consecuencia"],
                textos_evento[evento["consecuencia"]],
                tipo_registro="evento",
                posicion_codon=evento["codon_afectado"],
                posicion_nucleotido_cds=evento["posicion_relativa_cds"],
                tipo_variante=evento["tipo"],
                longitud=evento["longitud"]
            )
            comparacion["diferencias"].append(enriquecer_diferencia(diferencia))

    comparacion["diferencias"].sort(key=clave_orden_diferencia)

    # ------------------------------------------------------
    # ADVERTENCIAS
    # ------------------------------------------------------
    if any(base not in "ACGT" for base in cds_ref["secuencia"] + cds_muestra):
        advertencias.append(
            "La presencia de nucleótidos ambiguos puede impedir "
            "la clasificación precisa de algunos codones."
        )

    if marco["marco_final_alterado"]:
        advertencias.append(
            "El marco de lectura permanece desplazado al final "
            "de la CDS. Los codones afectados no se clasifican "
            "como missense independientes."
        )
    elif any(e["consecuencia"] == "restauracion_marco" for e in marco["eventos"]):
        advertencias.append(
            "El marco de lectura se restauró después de uno o "
            "más eventos. Las consecuencias proteicas posteriores "
            "se interpretan mediante alineamiento de proteínas."
        )

    # La diferencia se calcula a partir de los indels reales
    # dentro de la CDS, no de la longitud tras cortar un STOP.
    diferencia_longitud_indels = marco["desplazamiento_final"]

    if diferencia_longitud_indels != 0:
        if diferencia_longitud_indels % 3 == 0:
            advertencias.append(
                "Las inserciones o deleciones producen un cambio "
                "neto de longitud múltiplo de tres. Esto conserva "
                "el marco de lectura al final de la CDS."
            )
        else:
            advertencias.append(
                "Las inserciones o deleciones producen un cambio "
                "neto de longitud que no es múltiplo de tres. "
                "Esto produce un desplazamiento del marco de lectura."
            )

    # ------------------------------------------------------
    # CONTEO DE CONSECUENCIAS
    # ------------------------------------------------------
    conteo = {}
    for diferencia in comparacion["diferencias"]:
        tipo = diferencia["consecuencia"]
        conteo[tipo] = conteo.get(tipo, 0) + 1

    return {
        "metodo_cds": metodo_cds,
        "coordenadas_cds_referencia": {
            "inicio": cds_ref["inicio"] + 1,
            "fin": cds_ref["fin"],
            "marco_lectura": cds_ref["marco_lectura"]
        },
        "marco_lectura": cds_ref["marco_lectura"],
        "cds_referencia": cds_ref["secuencia"],
        "cds_muestra": cds_muestra,
        "cds_referencia_termina_en_stop": cds_ref["termina_en_stop"],
        "variantes_en_cds": variantes_cds,
        "proteinas": comparacion,
        "resumen_consecuencias": conteo,
        "analisis_marco_lectura": marco,
        "advertencias": advertencias
    }


# ==========================================================
# FUNCIÓN PRINCIPAL
# ==========================================================
def analizar_variantes(
    secuencia_referencia: str,
    secuencia_muestra: str,
    tipo_analisis: str = "basico",
    metodo_cds: Optional[str] = None,
    marco_lectura: Optional[int] = None,
    inicio_cds: Optional[int] = None,
    fin_cds: Optional[int] = None
):
    """
    Realiza el análisis comparativo entre una referencia
    y una secuencia de muestra.
    Admite análisis básico y análisis avanzado.
    """
    if tipo_analisis not in ("basico", "avanzado"):
        raise ErrorDeAnalisis("El tipo de análisis debe ser basico o avanzado.")

    referencia = limpiar_secuencia(secuencia_referencia, "de referencia")
    muestra = limpiar_secuencia(secuencia_muestra, "de muestra")

    # ------------------------------------------------------
    # ALINEAMIENTO
    # ------------------------------------------------------
    alineamiento = primer_alineamiento(
        crear_alineador(), referencia, muestra, "las secuencias"
    )
    variantes = obtener_variantes(referencia, muestra, alineamiento)
    ref_alineada, muestra_alineada = construir_alineamiento(
        referencia, muestra, alineamiento
    )

    # ------------------------------------------------------
    # IDENTIDAD
    # ------------------------------------------------------
    posiciones_comparables = 0
    coincidencias = 0
    for base_ref, base_muestra in zip(ref_alineada, muestra_alineada):
        if base_ref != "-" and base_muestra != "-":
            posiciones_comparables += 1
            if base_ref == base_muestra:
                coincidencias += 1

    identidad = (
        coincidencias / posiciones_comparables * 100
        if posiciones_comparables > 0 else 0
    )
    columnas_alineamiento = len(ref_alineada)
    identidad_global = (
        coincidencias / columnas_alineamiento * 100
        if columnas_alineamiento > 0 else 0
    )

    # ------------------------------------------------------
    # RESUMEN
    # ------------------------------------------------------
    resultado = {
        "tipo_analisis": tipo_analisis,
        "longitud_referencia": len(referencia),
        "longitud_muestra": len(muestra),
        "puntuacion_alineamiento": float(alineamiento.score),
        # Solo sobre columnas sin gap (puede ser 100 % con indels).
        "identidad_porcentual": round(identidad, 4),
        # Sobre todas las columnas del alineamiento, gaps incluidos.
        "identidad_global_porcentual": round(identidad_global, 4),
        "columnas_alineamiento": columnas_alineamiento,
        "total_variantes": len(variantes),
        "resumen": {
            "sustituciones": sum(1 for v in variantes if v["tipo"] == "sustitucion"),
            "inserciones": sum(1 for v in variantes if v["tipo"] == "insercion"),
            "deleciones": sum(1 for v in variantes if v["tipo"] == "delecion")
        },
        "variantes": variantes,
        "alineamiento": {
            "referencia": ref_alineada[:LONGITUD_MAXIMA_ALINEAMIENTO_VISUAL],
            "muestra": muestra_alineada[:LONGITUD_MAXIMA_ALINEAMIENTO_VISUAL],
            "truncado": columnas_alineamiento > LONGITUD_MAXIMA_ALINEAMIENTO_VISUAL
        },
        "parametros": {
            "algoritmo": "Alineamiento global",
            "coincidencia": PUNTUACION_COINCIDENCIA,
            "discordancia": PUNTUACION_DISCORDANCIA,
            "apertura_gap": PENALIZACION_APERTURA_GAP,
            "extension_gap": PENALIZACION_EXTENSION_GAP,
            "longitud_maxima": LONGITUD_MAXIMA
        },
        "advertencia": (
            "El resultado identifica diferencias entre las "
            "secuencias, pero no determina patogenicidad. "
            "En regiones repetitivas pueden existir varias "
            "ubicaciones igualmente válidas para una variante y las "
            "variantes no se normalizan (alineación a la izquierda o "
            "regla 3' de HGVS). La interpretación proteica depende de "
            "la correcta identificación de la región CDS y del marco "
            "de lectura."
        )
    }

    # ------------------------------------------------------
    # ANÁLISIS AVANZADO
    # ------------------------------------------------------
    if tipo_analisis == "avanzado":
        if metodo_cds is None:
            raise ErrorDeAnalisis(
                "Debes seleccionar un método de identificación CDS."
            )
        resultado["analisis_avanzado"] = analizar_consecuencias(
            referencia=referencia,
            muestra=muestra,
            variantes=variantes,
            ref_alineada=ref_alineada,
            muestra_alineada=muestra_alineada,
            metodo_cds=metodo_cds,
            marco_lectura=marco_lectura,
            inicio_cds=inicio_cds,
            fin_cds=fin_cds
        )

    logger.info(
        "Análisis %s completado: %d variantes (ref=%d nt, muestra=%d nt)",
        tipo_analisis, len(variantes), len(referencia), len(muestra)
    )
    return resultado