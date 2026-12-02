import logging
import threading
import time
from collections import defaultdict, deque
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.dependencies import get_current_user
from app.models.user import User
from app.services.variantes import (
    LONGITUD_MAXIMA,
    ErrorDeAnalisis,
    MetodoNoImplementado,
    analizar_variantes,
)

logger = logging.getLogger(__name__)


# ============================================================
# 1. CONFIGURACIÓN DEL ROUTER
# ============================================================

router = APIRouter(
    prefix="/api/variantes",
    tags=["Detector de variantes genéticas"]
)

# Margen para encabezados FASTA y saltos de línea. El límite real de
# nucleótidos lo valida el servicio (LONGITUD_MAXIMA); este máximo solo
# evita recibir cuerpos enormes antes de llegar a él.
MARGEN_FORMATO = 1000
LONGITUD_MAXIMA_TEXTO = LONGITUD_MAXIMA + MARGEN_FORMATO

# Límite de tasa: solicitudes permitidas por usuario en una ventana.
MAX_SOLICITUDES = 10
VENTANA_SEGUNDOS = 60


# ============================================================
# 2. LÍMITE DE TASA (en memoria, por usuario)
# ============================================================
# Es por proceso: si ejecutas varios workers, cada uno cuenta aparte.
# Para producción con varios workers conviene usar Redis (p. ej. slowapi).

_solicitudes = defaultdict(deque)
_candado = threading.Lock()


def _identificar_usuario(usuario: User) -> str:
    for atributo in ("id", "email", "username"):
        valor = getattr(usuario, atributo, None)
        if valor is not None:
            return str(valor)
    return "anonimo"


def limitar_solicitudes(usuario: User = Depends(get_current_user)) -> User:
    """Dependencia: autentica y aplica el límite de tasa al usuario."""
    clave = _identificar_usuario(usuario)
    ahora = time.monotonic()

    with _candado:
        registro = _solicitudes[clave]

        while registro and ahora - registro[0] > VENTANA_SEGUNDOS:
            registro.popleft()

        if len(registro) >= MAX_SOLICITUDES:
            espera = max(1, int(VENTANA_SEGUNDOS - (ahora - registro[0])))
            raise HTTPException(
                status_code=429,
                detail=(
                    "Has realizado demasiados análisis seguidos. "
                    f"Intenta de nuevo en {espera} segundos."
                ),
                headers={"Retry-After": str(espera)},
            )

        registro.append(ahora)

    return usuario


# ============================================================
# 3. MODELOS DE ENTRADA Y SALIDA
# ============================================================

class SolicitudAnalisis(BaseModel):

    secuencia_referencia: str = Field(
        min_length=1,
        max_length=LONGITUD_MAXIMA_TEXTO,
        description=(
            "Secuencia de referencia en formato FASTA o texto "
            f"(máximo {LONGITUD_MAXIMA} nucleótidos)."
        )
    )

    secuencia_muestra: str = Field(
        min_length=1,
        max_length=LONGITUD_MAXIMA_TEXTO,
        description=(
            "Secuencia experimental en formato FASTA o texto "
            f"(máximo {LONGITUD_MAXIMA} nucleótidos)."
        )
    )

    tipo_analisis: Literal["basico", "avanzado"] = Field(
        default="basico",
        description="Nivel de análisis solicitado."
    )

    # "refseq" se habilitará cuando esté implementado en el servicio.
    metodo_cds: Literal["primer_atg", "manual"] | None = Field(
        default=None,
        description="Método utilizado para identificar la región codificante."
    )

    marco_lectura: Literal[1, 2, 3] | None = Field(
        default=None,
        description=(
            "Marco de lectura (solo método manual). Desplaza el primer "
            "codón respecto a inicio_cds: 1 = sin desplazamiento."
        )
    )

    inicio_cds: int | None = Field(
        default=None,
        ge=1,
        description="Posición inicial de la CDS en la referencia (1-based)."
    )

    fin_cds: int | None = Field(
        default=None,
        ge=1,
        description="Posición final de la CDS en la referencia (1-based, inclusiva)."
    )

    model_config = ConfigDict(
        extra="forbid"
    )

    @model_validator(mode="after")
    def validar_opciones(self):

        if self.tipo_analisis == "basico":

            if any([
                self.metodo_cds is not None,
                self.marco_lectura is not None,
                self.inicio_cds is not None,
                self.fin_cds is not None
            ]):
                raise ValueError(
                    "Las opciones de CDS y marco de lectura "
                    "solo se utilizan en el análisis avanzado."
                )

            return self

        if self.metodo_cds is None:
            raise ValueError(
                "Debes seleccionar un método para identificar la CDS."
            )

        if self.metodo_cds == "manual":

            if self.inicio_cds is None or self.fin_cds is None:
                raise ValueError(
                    "El método manual requiere inicio_cds y fin_cds."
                )

            if self.fin_cds < self.inicio_cds:
                raise ValueError(
                    "fin_cds debe ser mayor o igual que inicio_cds."
                )

            if self.marco_lectura is None:
                raise ValueError(
                    "El método manual requiere seleccionar "
                    "un marco de lectura."
                )

        elif self.metodo_cds == "primer_atg":

            if any([
                self.marco_lectura is not None,
                self.inicio_cds is not None,
                self.fin_cds is not None
            ]):
                raise ValueError(
                    "El método primer_atg determina la CDS y el marco "
                    "a partir del ATG identificado; no admite "
                    "coordenadas ni marco manuales."
                )

        return self


class RespuestaAnalisis(BaseModel):
    mensaje: str
    resultado: dict[str, Any]


# ============================================================
# 4. ENDPOINT DE ANÁLISIS
# ============================================================
# Se declara con "def" (no "async def") a propósito: el alineamiento
# es CPU-bound y FastAPI lo ejecuta en un hilo, sin bloquear el
# bucle de eventos.

@router.post("/analizar", response_model=RespuestaAnalisis)
def realizar_analisis(
    consulta: SolicitudAnalisis,
    usuario: User = Depends(limitar_solicitudes)
):
    """
    Compara una secuencia de referencia con una secuencia
    experimental.

    Análisis básico:
    - Alineamiento global.
    - Sustituciones, inserciones y deleciones.

    Análisis avanzado:
    - Identificación de CDS (primer ATG o coordenadas manuales).
    - Traducción y comparación de proteínas (BLOSUM62).
    - Localización de cada cambio en ADN y proteína.
    - Interpretación de consecuencias moleculares.

    Requiere autenticación mediante JWT. Límite de
    10 análisis por minuto y usuario.
    """

    try:

        resultado = analizar_variantes(
            secuencia_referencia=consulta.secuencia_referencia,
            secuencia_muestra=consulta.secuencia_muestra,
            tipo_analisis=consulta.tipo_analisis,
            metodo_cds=consulta.metodo_cds,
            marco_lectura=consulta.marco_lectura,
            inicio_cds=consulta.inicio_cds,
            fin_cds=consulta.fin_cds
        )

        return {
            "mensaje": "Análisis de variantes realizado correctamente.",
            "resultado": resultado
        }

    except MetodoNoImplementado as error:

        raise HTTPException(
            status_code=501,
            detail=str(error)
        )

    except ErrorDeAnalisis as error:

        # Errores atribuibles a los datos de entrada: su mensaje es
        # seguro de mostrar al usuario.
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception:

        # Cualquier otro error (incluidos los ValueError internos de
        # Biopython) se registra con traza y no se expone al cliente.
        logger.exception("Error al realizar el análisis de variantes")

        raise HTTPException(
            status_code=500,
            detail="Ocurrió un error interno al analizar las secuencias."
        )