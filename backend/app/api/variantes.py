
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.core.dependencies import get_current_user
from app.models.user import User

from app.services.variantes import analizar_variantes


# ============================================================
# 1. CONFIGURACIÓN DEL ROUTER
# ============================================================

router = APIRouter(
    prefix="/api/variantes",
    tags=["Detector de variantes genéticas"]
)


# ============================================================
# 2. MODELO DE ENTRADA
# ============================================================

class SolicitudAnalisis(BaseModel):

    secuencia_referencia: str = Field(
        min_length=1,
        max_length=10000,
        description="Secuencia de referencia en formato FASTA o texto."
    )

    secuencia_muestra: str = Field(
        min_length=1,
        max_length=10000,
        description="Secuencia experimental en formato FASTA o texto."
    )

    model_config = ConfigDict(
        extra="forbid"
    )


# ============================================================
# 3. ENDPOINT DE ANÁLISIS
# ============================================================

@router.post("/analizar")
def realizar_analisis(
    consulta: SolicitudAnalisis,
    usuario: User = Depends(get_current_user)
):
    """
    Compara una secuencia de referencia con una secuencia
    experimental mediante alineamiento global.

    Identifica sustituciones, inserciones y deleciones.

    Requiere autenticación mediante JWT.
    """

    try:

        resultado = analizar_variantes(
            secuencia_referencia=consulta.secuencia_referencia,
            secuencia_muestra=consulta.secuencia_muestra
        )

        return {
            "mensaje": "Análisis de variantes realizado correctamente.",
            "resultado": resultado
        }

    except ValueError as error:

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:

        print(
            f"Error al realizar el análisis de variantes: {error}"
        )

        raise HTTPException(
            status_code=500,
            detail="Ocurrió un error interno al analizar las secuencias."
        )
