import re
from Bio.Align import PairwiseAligner
from Bio.Seq import Seq

# ==========================================================
# CONFIGURACIÓN
# ==========================================================
ALFABETO_VALIDO = set("ACGTRYSWKMBDHVN")
LONGITUD_MAXIMA = 5000
PUNTUACION_COINCIDENCIA = 2
PUNTUACION_DISCORDANCIA = -1
PENALIZACION_APERTURA_GAP = -5
PENALIZACION_EXTENSION_GAP = -1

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
    return interpretaciones.get(consecuencia, "Se detectó una diferencia proteica que requiere interpretación adicional.")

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
        raise ValueError(
            f"La secuencia {nombre} debe ser un texto."
        )
    lineas = secuencia.strip().splitlines()
    if not lineas:
        raise ValueError(
            f"La secuencia {nombre} está vacía."
        )
    encabezados = [
        linea for linea in lineas
        if linea.strip().startswith(">")
    ]
    if len(encabezados) > 1:
        raise ValueError(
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
        raise ValueError(
            f"La secuencia {nombre} no contiene nucleótidos."
        )
    caracteres_invalidos = sorted(
        set(resultado) - ALFABETO_VALIDO
    )
    if caracteres_invalidos:
        raise ValueError(
            f"La secuencia {nombre} contiene caracteres "
            f"no válidos: {', '.join(caracteres_invalidos)}."
        )
    if len(resultado) > LONGITUD_MAXIMA:
        raise ValueError(
            f"La secuencia {nombre} supera el máximo permitido "
            f"de {LONGITUD_MAXIMA} nucleótidos."
        )
    return resultado

# ==========================================================
# CONFIGURACIÓN DEL ALINEAMIENTO GLOBAL
# ==========================================================
def crear_alineador():
    alineador = PairwiseAligner()
    alineador.mode = "global"
    alineador.match_score = PUNTUACION_COINCIDENCIA
    alineador.mismatch_score = PUNTUACION_DISCORDANCIA
    alineador.open_gap_score = PENALIZACION_APERTURA_GAP
    alineador.extend_gap_score = PENALIZACION_EXTENSION_GAP
    return alineador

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
def obtener_variantes(
    referencia,
    muestra,
    alineamiento
):
    variantes = []
    coordenadas = alineamiento.coordinates
    for i in range(coordenadas.shape[1] - 1):
        ref_inicio = int(coordenadas[0, i])
        ref_fin = int(coordenadas[0, i + 1])
        muestra_inicio = int(coordenadas[1, i])
        muestra_fin = int(coordenadas[1, i + 1])
        if (
            ref_fin > ref_inicio
            and muestra_fin > muestra_inicio
        ):
            fragmento_ref = referencia[
                ref_inicio:ref_fin
            ]
            fragmento_muestra = muestra[
                muestra_inicio:muestra_fin
            ]
            variantes.extend(
                detectar_sustituciones(
                    fragmento_ref,
                    fragmento_muestra,
                    ref_inicio,
                    muestra_inicio
                )
            )
        elif ref_fin > ref_inicio:
            fragmento_eliminado = referencia[
                ref_inicio:ref_fin
            ]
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
            fragmento_insertado = muestra[
                muestra_inicio:muestra_fin
            ]
            variantes.append({
                "tipo": "insercion",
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
def construir_alineamiento(
    referencia,
    muestra,
    alineamiento
):
    coordenadas = alineamiento.coordinates
    referencia_alineada = []
    muestra_alineada = []
    for i in range(coordenadas.shape[1] - 1):
        ref_inicio = int(coordenadas[0, i])
        ref_fin = int(coordenadas[0, i + 1])
        muestra_inicio = int(coordenadas[1, i])
        muestra_fin = int(coordenadas[1, i + 1])
        fragmento_ref = referencia[
            ref_inicio:ref_fin
        ]
        fragmento_muestra = muestra[
            muestra_inicio:muestra_fin
        ]
        if ref_fin > ref_inicio and muestra_fin > muestra_inicio:
            referencia_alineada.append(fragmento_ref)
            muestra_alineada.append(fragmento_muestra)
        elif ref_fin > ref_inicio:
            referencia_alineada.append(fragmento_ref)
            muestra_alineada.append("-" * len(fragmento_ref))
        elif muestra_fin > muestra_inicio:
            referencia_alineada.append("-" * len(fragmento_muestra))
            muestra_alineada.append(fragmento_muestra)
    return (
        "".join(referencia_alineada),
        "".join(muestra_alineada)
    )

# ==========================================================
# EXTRAER LA CDS DE LA SECUENCIA EXPERIMENTAL
# ==========================================================
def extraer_cds_muestra(
    referencia_alineada,
    muestra_alineada,
    inicio,
    fin
):
    """
    Extrae de la muestra la región alineada con la CDS
    delimitada en la referencia.
    Incluye inserciones dentro de la CDS y en su límite inicial,
    pero excluye las inserciones posteriores al límite final.
    """
    resultado = []
    posicion_referencia = 0
    for base_ref, base_muestra in zip(
        referencia_alineada,
        muestra_alineada
    ):
        if base_ref == "-":
            # Inserción respecto a la referencia.
            if (
                inicio <= posicion_referencia < fin
                and base_muestra != "-"
            ):
                resultado.append(base_muestra)
            continue
        if inicio <= posicion_referencia < fin:
            if base_muestra != "-":
                resultado.append(base_muestra)
        posicion_referencia += 1
    return "".join(resultado)
# ==========================================================
# IDENTIFICACIÓN DE LA CDS
# ==========================================================
def identificar_cds(
    referencia,
    metodo_cds,
    marco_lectura=None,
    inicio_cds=None,
    fin_cds=None
):
    """
    Identifica la región codificante en la referencia.
    Coordenadas manuales: posiciones 1-based e inclusivas.
    Primer ATG: método aproximado.
    RefSeq: pendiente de integrar con anotaciones NCBI.
    """
    advertencias = []
    if metodo_cds == "refseq":
        raise ValueError(
            "La identificación CDS mediante RefSeq todavía "
            "no está conectada. Por ahora utiliza primer_atg "
            "o manual."
        )
    if metodo_cds == "primer_atg":
        inicio = referencia.find("ATG")

        if inicio == -1:
            raise ValueError(
                "No se encontró un codón ATG en la referencia."
            )

        codones_stop = {"TAA", "TAG", "TGA"}
        fin = None

        # Buscar el primer codón STOP en el mismo marco
        for posicion in range(
            inicio + 3,
            len(referencia) - 2,
            3
        ):
            codon = referencia[posicion:posicion + 3]

            if codon in codones_stop:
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
            raise ValueError(
                "Debes indicar inicio_cds y fin_cds."
            )
        if marco_lectura not in (1, 2, 3):
            raise ValueError(
                "El marco de lectura debe ser 1, 2 o 3."
            )
        if inicio_cds < 1 or fin_cds > len(referencia):
            raise ValueError(
                "Las coordenadas CDS están fuera de los "
                "límites de la secuencia de referencia."
            )
        if fin_cds < inicio_cds:
            raise ValueError(
                "La coordenada final debe ser mayor o igual "
                "que la inicial."
            )
        inicio = inicio_cds - 1 + (marco_lectura - 1)
        fin = fin_cds
        marco = marco_lectura
    else:
        raise ValueError(
            "Método CDS no reconocido."
        )
    cds = referencia[inicio:fin]
    if len(cds) < 3:
        raise ValueError(
            "La región CDS debe contener al menos tres nucleótidos."
        )
    if not cds.startswith("ATG") and metodo_cds == "primer_atg":
        raise ValueError(
            "No fue posible establecer un inicio ATG válido."
        )
    if len(cds) % 3 != 0:
        advertencias.append(
            "La longitud de la CDS no es múltiplo de tres. "
            "Los nucleótidos finales incompletos no se "
            "traducirán como un codón."
        )
    return {
        "inicio": inicio,
        "fin": fin,
        "marco_lectura": marco,
        "secuencia": cds,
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
    return str(
        Seq(secuencia_completa).translate(
            to_stop=False
        )
    )

# ==========================================================
# CLASIFICACIÓN DE CONSECUENCIAS PROTEICAS
# ==========================================================
def clasificar_consecuencia(codon_ref, codon_alt):
    amino_ref = str(Seq(codon_ref).translate())
    amino_alt = str(Seq(codon_alt).translate())

    if amino_ref == amino_alt:
        consecuencia = "sinonima"
        descripcion = "El codón cambia, pero conserva el aminoácido."
    elif amino_alt == "*":
        consecuencia = "nonsense"
        descripcion = "Aparece un codón de parada donde antes había un aminoácido."
    elif amino_ref == "*":
        consecuencia = "perdida_stop"
        descripcion = "Se pierde un codón de parada."
    elif amino_ref == "X" or amino_alt == "X":
        consecuencia = "no_clasificable"
        descripcion = "No se puede determinar con certeza la consecuencia debido a un codón ambiguo."
    elif PROPIEDADES_AMINOACIDOS.get(amino_ref) == PROPIEDADES_AMINOACIDOS.get(amino_alt):
        consecuencia = "missense_conservadora"
        descripcion = "El aminoácido cambia, pero ambos pertenecen al mismo grupo fisicoquímico general."
    else:
        consecuencia = "missense_radical"
        descripcion = "El aminoácido cambia a otro con un grupo fisicoquímico general diferente."

    return {
        "consecuencia": consecuencia,
        "descripcion": descripcion,
        "interpretacion": interpretar_consecuencia(consecuencia),
        "aminoacido_referencia": amino_ref,
        "aminoacido_alternativo": amino_alt,
        "nombre_aminoacido_referencia": NOMBRES_AMINOACIDOS.get(amino_ref, amino_ref),
        "nombre_aminoacido_alternativo": NOMBRES_AMINOACIDOS.get(amino_alt, amino_alt),
        "detalle_aminoacido_referencia": describir_aminoacido(amino_ref),
        "detalle_aminoacido_alternativo": describir_aminoacido(amino_alt),
        "propiedades_conservadas": (
            PROPIEDADES_AMINOACIDOS.get(amino_ref) == PROPIEDADES_AMINOACIDOS.get(amino_alt)
            if amino_ref not in ("*", "X") and amino_alt not in ("*", "X")
            else None
        ),
        "cambio_en_aminoacido": amino_ref != amino_alt
    }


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
        tipo = variante["tipo"]
        if tipo == "insercion":
            posicion = variante["posicion_inicio"]
            afecta = inicio <= posicion < fin
        else:
            inicio_variante = variante["posicion_inicio"] - 1
            fin_variante = variante["posicion_fin"]
            afecta = (
                inicio_variante < fin
                and fin_variante > inicio
            )
        if afecta:
            resultado.append(variante)
    return resultado

def obtener_intervalos_frameshift(eventos):
    """
    Identifica los intervalos afectados por un desplazamiento
    del marco de lectura.
    El intervalo comienza cuando aparece el frameshift y termina
    cuando se restaura el marco.
    La comparación posicional no se reanuda automáticamente
    después de la restauración.
    """
    inicio = None
    intervalos = []
    for evento in eventos:
        if (
            evento["consecuencia"] == "frameshift"
            and inicio is None
        ):
            inicio = evento["codon_afectado"]
        elif (
            evento["consecuencia"] == "restauracion_marco"
            and inicio is not None
        ):
            intervalos.append(
                (inicio, evento["codon_afectado"])
            )
            inicio = None
    if inicio is not None:
        intervalos.append((inicio, None))
    return intervalos

def codon_en_intervalos_frameshift(posicion, intervalos):
    """
    Comprueba si un codón pertenece a una región afectada
    por frameshift.
    """
    return any(
        posicion >= inicio
        and (fin is None or posicion <= fin)
        for inicio, fin in intervalos
    )
# ==========================================================
# COMPARACIÓN DE PROTEÍNAS Y CODONES
# ==========================================================


def comparar_proteinas(
    cds_referencia,
    cds_muestra,
    intervalos_frameshift=None
):
    """
    Compara las proteínas mediante alineamiento global.
    Cuando existen regiones afectadas por frameshift:
    - Identifica las posiciones afectadas.
    - Evita clasificar esos cambios como missense independientes.
    - Detecta codones STOP dentro de esas regiones.
    - Recupera la correspondencia entre posiciones de referencia
        y muestra después de una restauración del marco.
    """
    intervalos_frameshift = intervalos_frameshift or []
    proteina_ref = traducir_secuencia(cds_referencia)
    proteina_muestra = traducir_secuencia(cds_muestra)
    codones_ref = [
        cds_referencia[i:i + 3]
        for i in range(0, len(cds_referencia) - 2, 3)
    ]
    codones_muestra = [
        cds_muestra[i:i + 3]
        for i in range(0, len(cds_muestra) - 2, 3)
    ]
    diferencias = []
    # ------------------------------------------------------
    # UTILIDADES INTERNAS
    # ------------------------------------------------------
    def esta_afectado(posicion_ref):
        if posicion_ref is None:
            return False
        return codon_en_intervalos_frameshift(
            posicion_ref,
            intervalos_frameshift
        )
    def obtener_codones(proteina, codones, indices):
        return [
            codones[i]
            for i in indices
            if 0 <= i < len(codones)
        ]
    def registrar_stop(amino_ref, amino_alt):
        """
        Actualiza las banderas cuando aparece un STOP
        en una secuencia y no en la otra.
        """
        stop_ref = "*" in amino_ref
        stop_alt = "*" in amino_alt
        nuevo_stop_ref = stop_ref and not stop_alt
        nuevo_stop_alt = stop_alt and not stop_ref
        return nuevo_stop_ref, nuevo_stop_alt
    # ------------------------------------------------------
    # ALINEAMIENTO GLOBAL DE PROTEÍNAS
    # ------------------------------------------------------
    alineador = PairwiseAligner()
    alineador.mode = "global"
    alineador.match_score = 2
    alineador.mismatch_score = -1
    alineador.open_gap_score = -5
    alineador.extend_gap_score = -1
    alineamientos = alineador.align(
        proteina_ref,
        proteina_muestra
    )
    if len(alineamientos) == 0:
        raise ValueError(
            "No fue posible realizar el alineamiento "
            "de las proteínas."
        )
    alineamiento = alineamientos[0]
    indices = alineamiento.indices
    parada_prematura_ref = False
    parada_prematura_muestra = False
    columna = 0
    # ------------------------------------------------------
    # RECORRER LAS COLUMNAS DEL ALINEAMIENTO
    # ------------------------------------------------------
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
            tipo_gap = (
                "insercion"
                if es_insercion
                else "delecion"
            )
            # Agrupar posiciones consecutivas del mismo gap.
            while columna < indices.shape[1]:
                ref_actual = int(indices[0, columna])
                alt_actual = int(indices[1, columna])
                mismo_gap = (
                    ref_actual == -1
                    if es_insercion
                    else alt_actual == -1
                )
                if not mismo_gap:
                    break
                if ref_actual >= 0:
                    indices_ref_bloque.append(ref_actual)
                if alt_actual >= 0:
                    indices_alt_bloque.append(alt_actual)
                columna += 1
            amino_ref = "".join(
                proteina_ref[i]
                for i in indices_ref_bloque
            )
            amino_alt = "".join(
                proteina_muestra[i]
                for i in indices_alt_bloque
            )
            codones_bloque_ref = obtener_codones(
                proteina_ref,
                codones_ref,
                indices_ref_bloque
            )
            codones_bloque_alt = obtener_codones(
                proteina_muestra,
                codones_muestra,
                indices_alt_bloque
            )
            # ----------------------------------------------
            # DETERMINAR SI EL GAP ESTÁ EN UN FRAMESHIFT
            # ----------------------------------------------
            if indices_ref_bloque:
                posiciones_ref = [
                    i + 1
                    for i in indices_ref_bloque
                ]
                afectado = any(
                    esta_afectado(posicion)
                    for posicion in posiciones_ref
                )
                posicion_ref = posiciones_ref[0]
            else:
                # Para una inserción de aminoácidos,
                # buscar el codón de referencia anterior.
                anterior = None
                for k in range(columna - len(indices_alt_bloque) - 1, -1, -1):
                    candidato = int(indices[0, k])
                    if candidato >= 0:
                        anterior = candidato
                        break
                if anterior is not None:
                    posicion_ref = anterior + 1
                else:
                    posicion_ref = 1
                afectado = esta_afectado(posicion_ref)
            posicion_alt = (
                indices_alt_bloque[0] + 1
                if indices_alt_bloque
                else None
            )
            # ----------------------------------------------
            # DETECTAR STOP INCLUSO DENTRO DEL FRAMESHIFT
            # ----------------------------------------------
            nuevo_stop_ref, nuevo_stop_alt = registrar_stop(
                amino_ref,
                amino_alt
            )
            if afectado:
                if nuevo_stop_alt:
                    consecuencia = "stop_prematuro_en_frameshift"
                    descripcion = (
                        "Se detecta un codón STOP dentro de una "
                        "región afectada por frameshift. Su aparición "
                        "se informa sin clasificarla como una "
                        "sustitución independiente."
                    )
                else:
                    consecuencia = "afectado_por_frameshift"
                    descripcion = (
                        "La diferencia pertenece a una región "
                        "afectada por desplazamiento del marco "
                        "de lectura."
                    )
            elif (
                parada_prematura_ref
                or parada_prematura_muestra
            ):
                consecuencia = "posterior_a_stop_prematuro"
                descripcion = (
                    "La diferencia se encuentra después de una "
                    "parada prematura en una de las proteínas."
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
                    "Se identifica una deleción de uno o más "
                    "aminoácidos respecto a la proteína de referencia."
                )
            diferencias.append({
                "posicion_codon": posicion_ref,
                "posicion_codon_referencia": posicion_ref,
                "posicion_codon_muestra": posicion_alt,
                "codon_referencia": (
                    "".join(codones_bloque_ref)
                    if codones_bloque_ref
                    else None
                ),
                "codon_alternativo": (
                    "".join(codones_bloque_alt)
                    if codones_bloque_alt
                    else None
                ),
                "aminoacidos_referencia": amino_ref,
                "aminoacidos_alternativos": amino_alt,
                "longitud_aminoacidos": max(
                    len(amino_ref),
                    len(amino_alt)
                ),
                "consecuencia": consecuencia,
                "descripcion": descripcion
            })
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
        codon_ref = (
            codones_ref[indice_ref]
            if indice_ref < len(codones_ref)
            else None
        )
        codon_alt = (
            codones_muestra[indice_alt]
            if indice_alt < len(codones_muestra)
            else None
        )
        posicion_ref = indice_ref + 1
        posicion_alt = indice_alt + 1
        afectado = esta_afectado(posicion_ref)
        nuevo_stop_ref, nuevo_stop_alt = registrar_stop(
            amino_ref,
            amino_alt
        )
        # ----------------------------------------------
        # REGIÓN AFECTADA POR FRAMESHIFT
        # ----------------------------------------------
        if afectado:
            if nuevo_stop_alt:
                diferencias.append({

                    "posicion_codon": posicion_ref,
                    "posicion_codon_referencia": posicion_ref,
                    "posicion_codon_muestra": posicion_alt,
                    "codon_referencia": codon_ref,
                    "codon_alternativo": codon_alt,
                    "aminoacido_referencia": amino_ref,
                    "aminoacido_alternativo": amino_alt,
                    "consecuencia": "stop_prematuro_en_frameshift",
                    "descripcion": (
                        "Se detecta un codón STOP dentro de una "
                        "región afectada por frameshift."
                    )
                })
            elif amino_ref != amino_alt:
                diferencias.append({
                    "posicion_codon": posicion_ref,
                    "posicion_codon_referencia": posicion_ref,
                    "posicion_codon_muestra": posicion_alt,
                    "codon_referencia": codon_ref,
                    "codon_alternativo": codon_alt,
                    "aminoacido_referencia": amino_ref,
                    "aminoacido_alternativo": amino_alt,
                    "consecuencia": "afectado_por_frameshift",
                    "descripcion": (
                        "El aminoácido pertenece a una región "
                        "afectada por desplazamiento del marco "
                        "de lectura. No se clasifica como "
                        "missense independiente."
                    )
                })
        # ----------------------------------------------
        # DIFERENCIAS POSTERIORES A UN STOP PREMATURO
        # ----------------------------------------------
        elif (
            parada_prematura_ref
            or parada_prematura_muestra
        ):
            if amino_ref != amino_alt:
                diferencias.append({
                    "posicion_codon": posicion_ref,
                    "posicion_codon_referencia": posicion_ref,
                    "posicion_codon_muestra": posicion_alt,
                    "codon_referencia": codon_ref,
                    "codon_alternativo": codon_alt,
                    "aminoacido_referencia": amino_ref,
                    "aminoacido_alternativo": amino_alt,
                    "consecuencia": "posterior_a_stop_prematuro",
                    "descripcion": (
                        "La diferencia se encuentra después de "
                        "una parada prematura en una de las proteínas."
                    )
                })
        # ----------------------------------------------
        # DIFERENCIAS FUERA DEL FRAMESHIFT
        # ----------------------------------------------
        elif codon_ref != codon_alt:
            clasificacion = clasificar_consecuencia(
                codon_ref,
                codon_alt
            )
            clasificacion.update({
                "posicion_codon": posicion_ref,
                "posicion_codon_referencia": posicion_ref,
                "posicion_codon_muestra": posicion_alt,
                "codon_referencia": codon_ref,
                "codon_alternativo": codon_alt,
                "nombre_aminoacido_referencia":
                    NOMBRES_AMINOACIDOS.get(
                        amino_ref,
                        amino_ref
                    ),
                "nombre_aminoacido_alternativo":
                    NOMBRES_AMINOACIDOS.get(
                        amino_alt,
                        amino_alt
                    ),
                "propiedad_referencia":
                    PROPIEDADES_AMINOACIDOS.get(amino_ref),
                "propiedad_alternativa":
                    PROPIEDADES_AMINOACIDOS.get(amino_alt)
            })
            diferencias.append(clasificacion)
        # ----------------------------------------------
        # ACTUALIZAR ESTADO DE LOS STOP
        # ----------------------------------------------
        if nuevo_stop_ref:
            parada_prematura_ref = True
        if nuevo_stop_alt:
            parada_prematura_muestra = True
        columna += 1
    # Enriquecer también las diferencias por inserciones, deleciones
    # y frameshift con descriptores de los aminoácidos involucrados.
    for diferencia in diferencias:
        consecuencia = diferencia.get("consecuencia", "no_clasificable")
        diferencia.setdefault("interpretacion", interpretar_consecuencia(consecuencia))

        amino_ref = diferencia.get("aminoacido_referencia")
        amino_alt = diferencia.get("aminoacido_alternativo")
        if amino_ref is not None:
            diferencia.setdefault("detalle_aminoacido_referencia", describir_aminoacido(amino_ref))
            diferencia.setdefault("nombre_aminoacido_referencia", NOMBRES_AMINOACIDOS.get(amino_ref, amino_ref))
            diferencia.setdefault("propiedad_referencia", PROPIEDADES_AMINOACIDOS.get(amino_ref))
        if amino_alt is not None:
            diferencia.setdefault("detalle_aminoacido_alternativo", describir_aminoacido(amino_alt))
            diferencia.setdefault("nombre_aminoacido_alternativo", NOMBRES_AMINOACIDOS.get(amino_alt, amino_alt))
            diferencia.setdefault("propiedad_alternativa", PROPIEDADES_AMINOACIDOS.get(amino_alt))

        aminoacidos_ref = diferencia.get("aminoacidos_referencia")
        aminoacidos_alt = diferencia.get("aminoacidos_alternativos")
        if aminoacidos_ref is not None:
            diferencia["detalles_aminoacidos_referencia"] = [
                describir_aminoacido(aa) for aa in aminoacidos_ref
            ]
        if aminoacidos_alt is not None:
            diferencia["detalles_aminoacidos_alternativos"] = [
                describir_aminoacido(aa) for aa in aminoacidos_alt
            ]

    return {
        "proteina_referencia": proteina_ref,
        "proteina_muestra": proteina_muestra,
        "longitud_proteina_referencia": len(proteina_ref),
        "longitud_proteina_muestra": len(proteina_muestra),
        "hay_cambio_en_secuencia_proteica": proteina_ref != proteina_muestra,
        "diferencias": diferencias,
        "nota_interpretacion": (
            "Las propiedades fisicoquímicas y categorías conservadora/radical "
            "son descriptores orientativos. No predicen por sí solas la función, "
            "patogenicidad ni benignidad de una variante."
        )
    }


# ==========================================================
# DETECCIÓN DE ALTERACIONES DEL MARCO DE LECTURA
# ==========================================================
def analizar_marco_lectura(
    variantes,
    inicio_cds,
    fin_cds
):
    """
    Evalúa el efecto acumulado de inserciones y deleciones
    sobre el marco de lectura dentro de la CDS.
    Identifica:
    - Frameshift.
    - Frameshift mantenido.
    - Restauración del marco.
    - Indels que no alteran el marco.
    """
    eventos = []
    desplazamiento = 0
    indels = [
        variante
        for variante in obtener_variantes_en_cds(
            variantes,
            inicio_cds,
            fin_cds
        )
        if variante["tipo"] in (
            "insercion",
            "delecion"
        )
    ]
    def posicion_relativa(variante):
        if variante["tipo"] == "insercion":
            return variante["posicion_inicio"] - inicio_cds
        return (
            variante["posicion_inicio"] - 1
        ) - inicio_cds
    indels.sort(
        key=lambda variante: (
            posicion_relativa(variante),
            variante["tipo"]
        )
    )
    marco_previo_alterado = False
    for variante in indels:
        longitud = variante["longitud"]
        posicion_rel = posicion_relativa(variante)
        if variante["tipo"] == "insercion":
            desplazamiento += longitud
        else:
            desplazamiento -= longitud
        marco_actual_alterado = desplazamiento % 3 != 0
        if (
            not marco_previo_alterado
            and marco_actual_alterado
        ):
            consecuencia = "frameshift"
        elif (
            marco_previo_alterado
            and not marco_actual_alterado
        ):
            consecuencia = "restauracion_marco"
        elif marco_actual_alterado:
            consecuencia = "frameshift_mantenido"
        else:
            consecuencia = "indel_sin_frameshift"
        codon_afectado = max(
            1,
            (max(0, posicion_rel) // 3) + 1
        )
        eventos.append({
            "tipo": variante["tipo"],
            "posicion": variante["posicion_inicio"],
            "posicion_relativa_cds": posicion_rel + 1,
            "longitud": longitud,
            "codon_afectado": codon_afectado,
            "desplazamiento_acumulado": desplazamiento,
            "marco_alterado": marco_actual_alterado,
            "marco_restaurado": (
                marco_previo_alterado
                and not marco_actual_alterado
            ),
            "consecuencia": consecuencia
        })
        marco_previo_alterado = marco_actual_alterado
    return {
        "eventos": eventos,
        "desplazamiento_final": desplazamiento,
        "marco_final_alterado": desplazamiento % 3 != 0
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
    marco_lectura=None,
    inicio_cds=None,
    fin_cds=None
):
    cds_ref = identificar_cds(
        referencia=referencia,
        metodo_cds=metodo_cds,
        marco_lectura=marco_lectura,
        inicio_cds=inicio_cds,
        fin_cds=fin_cds
    )
    cds_muestra = extraer_cds_muestra(
        referencia_alineada=ref_alineada,
        muestra_alineada=muestra_alineada,
        inicio=cds_ref["inicio"],
        fin=cds_ref["fin"]
    )
    if not cds_muestra:
        raise ValueError(
            "No fue posible recuperar la región CDS "
            "correspondiente en la secuencia de muestra."
        )
    # ------------------------------------------------------
    # FILTRAR VARIANTES QUE AFECTAN LA CDS
    # ------------------------------------------------------
    variantes_cds = obtener_variantes_en_cds(
        variantes,
        cds_ref["inicio"],
        cds_ref["fin"]
    )
    # ------------------------------------------------------
    # ANALIZAR CAMBIOS DEL MARCO DE LECTURA
    # ------------------------------------------------------
    marco = analizar_marco_lectura(
        variantes_cds,
        cds_ref["inicio"],
        cds_ref["fin"]
    )
    # ------------------------------------------------------
    # IDENTIFICAR REGIONES AFECTADAS POR FRAMESHIFT
    # ------------------------------------------------------
    intervalos_frameshift = obtener_intervalos_frameshift(
        marco["eventos"]
    )
    # ------------------------------------------------------
    # COMPARAR PROTEÍNAS
    # ------------------------------------------------------
    comparacion = comparar_proteinas(
        cds_ref["secuencia"],
        cds_muestra,
        intervalos_frameshift=intervalos_frameshift
    )
    # ------------------------------------------------------
    # INCORPORAR EVENTOS DE FRAMESHIFT Y RESTAURACIÓN
    # ------------------------------------------------------
    for evento in marco["eventos"]:
        if evento["consecuencia"] == "frameshift":
            comparacion["diferencias"].append({
                "consecuencia": "frameshift",
                "descripcion": (
                    "Una inserción o deleción cambia el marco "
                    "de lectura a partir de esta región."
                ),
                "posicion_codon": evento["codon_afectado"],
                "posicion_nucleotido_cds":
                    evento["posicion_relativa_cds"],
                "tipo_variante": evento["tipo"],
                "longitud": evento["longitud"]
            })
        elif evento["consecuencia"] == "restauracion_marco":
            comparacion["diferencias"].append({
                "consecuencia": "restauracion_marco",
                "descripcion": (
                    "Una variante posterior compensa el desplazamiento "
                    "acumulado y restaura la fase del marco de lectura. "
                    "La correspondencia de aminoácidos posterior debe "
                    "interpretarse considerando el alineamiento proteico."
                ),
                "posicion_codon": evento["codon_afectado"],
                "posicion_nucleotido_cds":
                    evento["posicion_relativa_cds"],
                "tipo_variante": evento["tipo"],
                "longitud": evento["longitud"]
            })
    # ------------------------------------------------------
    # ADVERTENCIAS
    # ------------------------------------------------------
    advertencias = list(cds_ref["advertencias"])
    if any(
        base not in "ACGT"
        for base in cds_ref["secuencia"] + cds_muestra
    ):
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
    elif any(
        evento["consecuencia"] == "restauracion_marco"
        for evento in marco["eventos"]
    ):
        advertencias.append(
            "El marco de lectura se restauró después de uno o "
            "más eventos. Las consecuencias proteicas posteriores "
            "se interpretan mediante alineamiento de proteínas."
        )
    # ------------------------------------------------------
    # DIFERENCIAS DE LONGITUD DE LAS CDS
    # ------------------------------------------------------
    diferencia_longitud = (
        len(cds_muestra) - len(cds_ref["secuencia"])
    )
    if diferencia_longitud != 0:
        if diferencia_longitud % 3 == 0:
            advertencias.append(
                "Las CDS tienen longitudes diferentes por una "
                "cantidad múltiplo de tres. Esto puede corresponder "
                "a una inserción o deleción en fase, que conserva "
                "el marco de lectura."
            )
        else:
            advertencias.append(
                "Las CDS tienen longitudes diferentes por una "
                "cantidad que no es múltiplo de tres. Esto puede "
                "producir un desplazamiento del marco de lectura."
            )
    # ------------------------------------------------------
    # CONTABILIZAR CONSECUENCIAS
    # ------------------------------------------------------
    conteo = {}
    for diferencia in comparacion["diferencias"]:
        tipo = diferencia["consecuencia"]
        conteo[tipo] = conteo.get(tipo, 0) + 1
    # ------------------------------------------------------
    # RESULTADO FINAL
    # ------------------------------------------------------
    return {
        "metodo_cds": metodo_cds,
        "coordenadas_cds_referencia": {
            "inicio": cds_ref["inicio"] + 1,
            "fin": cds_ref["fin"]
        },
        "marco_lectura": cds_ref["marco_lectura"],
        "cds_referencia": cds_ref["secuencia"],
        "cds_muestra": cds_muestra,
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
    metodo_cds: str = None,
    marco_lectura: int = None,
    inicio_cds: int = None,
    fin_cds: int = None
):
    """
    Realiza el análisis comparativo entre una referencia
    y una secuencia de muestra.
    Admite análisis básico y análisis avanzado.
    """
    # ------------------------------------------------------
    # 1. VALIDAR NIVEL DE ANÁLISIS
    # ------------------------------------------------------
    if tipo_analisis not in ("basico", "avanzado"):
        raise ValueError(
            "El tipo de análisis debe ser basico o avanzado."
        )
    # ------------------------------------------------------
    # 2. LIMPIAR SECUENCIAS
    # ------------------------------------------------------
    referencia = limpiar_secuencia(
        secuencia_referencia,
        "de referencia"
    )
    muestra = limpiar_secuencia(
        secuencia_muestra,
        "de muestra"
    )
    # ------------------------------------------------------
    # 3. CREAR ALINEAMIENTO
    # ------------------------------------------------------
    alineador = crear_alineador()
    alineamientos = alineador.align(
        referencia,
        muestra
    )
    if len(alineamientos) == 0:
        raise RuntimeError(
            "No fue posible realizar el alineamiento."
        )
    alineamiento = alineamientos[0]
    # ------------------------------------------------------
    # 4. OBTENER VARIANTES
    # ------------------------------------------------------
    variantes = obtener_variantes(
        referencia,
        muestra,
        alineamiento
    )
    # ------------------------------------------------------
    # 5. CONSTRUIR ALINEAMIENTO VISUAL
    # ------------------------------------------------------
    ref_alineada, muestra_alineada = construir_alineamiento(
        referencia,
        muestra,
        alineamiento
    )
    # ------------------------------------------------------
    # 6. CALCULAR IDENTIDAD
    # ------------------------------------------------------
    posiciones_comparables = 0
    coincidencias = 0
    for base_ref, base_muestra in zip(
        ref_alineada,
        muestra_alineada
    ):
        if base_ref != "-" and base_muestra != "-":
            posiciones_comparables += 1
            if base_ref == base_muestra:
                coincidencias += 1
    identidad = (
        coincidencias / posiciones_comparables * 100
        if posiciones_comparables > 0
        else 0
    )
    # ------------------------------------------------------
    # 7. RESUMEN DE VARIANTES
    # ------------------------------------------------------
    cantidad_sustituciones = sum(
        1 for v in variantes
        if v["tipo"] == "sustitucion"
    )
    cantidad_inserciones = sum(
        1 for v in variantes
        if v["tipo"] == "insercion"
    )
    cantidad_deleciones = sum(
        1 for v in variantes
        if v["tipo"] == "delecion"
    )
    # ------------------------------------------------------
    # 8. RESULTADO BÁSICO
    # ------------------------------------------------------
    resultado = {
        "tipo_analisis": tipo_analisis,
        "longitud_referencia": len(referencia),
        "longitud_muestra": len(muestra),
        "puntuacion_alineamiento": float(
            alineamiento.score
        ),
        "identidad_porcentual": round(
            identidad,
            4
        ),
        "total_variantes": len(variantes),
        "resumen": {
            "sustituciones": cantidad_sustituciones,
            "inserciones": cantidad_inserciones,
            "deleciones": cantidad_deleciones
        },
        "variantes": variantes,
        "alineamiento": {
            "referencia": ref_alineada[:3000],
            "muestra": muestra_alineada[:3000],
            "truncado": len(ref_alineada) > 3000
        },
        "parametros": {
            "algoritmo": "Alineamiento global",
            "coincidencia": PUNTUACION_COINCIDENCIA,
            "discordancia": PUNTUACION_DISCORDANCIA,
            "apertura_gap": PENALIZACION_APERTURA_GAP,
            "extension_gap": PENALIZACION_EXTENSION_GAP
        },
        "advertencia": (
            "El resultado identifica diferencias entre las "
            "secuencias, pero no determina patogenicidad. "
            "En regiones repetitivas pueden existir varias "
            "ubicaciones igualmente válidas para una variante. "
            "La interpretación proteica depende de la correcta "
            "identificación de la región CDS y del marco de lectura."
        )
    }
    # ------------------------------------------------------
    # 9. ANÁLISIS AVANZADO
    # ------------------------------------------------------
    if tipo_analisis == "avanzado":
        if metodo_cds is None:
            raise ValueError(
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
    return resultado
