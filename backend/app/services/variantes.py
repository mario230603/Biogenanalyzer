
import re

from Bio.Align import PairwiseAligner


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
# VALIDACIÓN Y LIMPIEZA DE SECUENCIAS
# ==========================================================

def limpiar_secuencia(secuencia: str, nombre: str) -> str:
    """
    Limpia una secuencia de ADN.

    Permite secuencias en formato FASTA o secuencias simples.
    Acepta códigos IUPAC de nucleótidos.
    Convierte U en T para trabajar con una representación
    de ADN.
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

    # Eliminar encabezados FASTA.
    lineas_secuencia = [
        linea for linea in lineas
        if not linea.strip().startswith(">")
    ]

    resultado = "".join(lineas_secuencia)

    # Eliminar espacios y saltos de línea.
    resultado = re.sub(r"\s+", "", resultado)

    resultado = resultado.upper()

    if not resultado:
        raise ValueError(
            f"La secuencia {nombre} no contiene nucleótidos."
        )

    # Permitir ARN y convertir U en T.
    resultado = resultado.replace("U", "T")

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
    """
    Configura un alineamiento global con PairwiseAligner.
    """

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
    """
    Identifica regiones consecutivas de sustituciones.
    """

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
    """
    Interpreta las coordenadas del alineamiento global
    para identificar sustituciones, inserciones y deleciones.
    """

    variantes = []

    coordenadas = alineamiento.coordinates

    for i in range(coordenadas.shape[1] - 1):

        ref_inicio = int(coordenadas[0, i])
        ref_fin = int(coordenadas[0, i + 1])

        muestra_inicio = int(coordenadas[1, i])
        muestra_fin = int(coordenadas[1, i + 1])

        # --------------------------------------------------
        # REGIÓN ALINEADA: posible coincidencia o sustitución
        # --------------------------------------------------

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

        # --------------------------------------------------
        # DELECIÓN: hay nucleótidos en referencia,
        # pero no en la muestra.
        # --------------------------------------------------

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

        # --------------------------------------------------
        # INSERCIÓN: hay nucleótidos en la muestra,
        # pero no en la referencia.
        # --------------------------------------------------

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
    """
    Construye las dos secuencias alineadas incluyendo gaps.
    """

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
# FUNCIÓN PRINCIPAL
# ==========================================================

def analizar_variantes(
    secuencia_referencia: str,
    secuencia_muestra: str
):
    """
    Realiza el análisis comparativo entre una secuencia
    de referencia y una secuencia experimental.

    Devuelve:
    - Longitud de ambas secuencias.
    - Puntuación del alineamiento global.
    - Porcentaje de identidad.
    - Variantes detectadas.
    - Alineamiento visual.
    """

    # ------------------------------------------------------
    # 1. LIMPIAR Y VALIDAR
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
    # 2. CREAR ALINEADOR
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

    # Se utiliza el primer alineamiento de máxima puntuación.
    alineamiento = alineamientos[0]

    # ------------------------------------------------------
    # 3. OBTENER VARIANTES
    # ------------------------------------------------------

    variantes = obtener_variantes(
        referencia,
        muestra,
        alineamiento
    )

    # ------------------------------------------------------
    # 4. CONSTRUIR ALINEAMIENTO VISUAL
    # ------------------------------------------------------

    ref_alineada, muestra_alineada = construir_alineamiento(
        referencia,
        muestra,
        alineamiento
    )

    # ------------------------------------------------------
    # 5. CALCULAR IDENTIDAD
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
    # 6. RESUMEN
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
    # 7. RESULTADO
    # ------------------------------------------------------

    return {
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
            "La interpretación de consecuencias proteicas "
            "requiere identificar correctamente la región CDS "
            "y el marco de lectura."
        )
    }
