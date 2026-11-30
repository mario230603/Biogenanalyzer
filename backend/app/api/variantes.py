
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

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

    tipo_analisis: Literal["basico", "avanzado"] = Field(
        default="basico",
        description="Nivel de análisis solicitado."
    )

    metodo_cds: Literal["primer_atg", "manual", "refseq"] | None = Field(
        default=None,
        description="Método utilizado para identificar la región codificante."
    )

    marco_lectura: Literal[1, 2, 3] | None = Field(
        default=None,
        description="Marco de lectura: 1, 2 o 3."
    )

    inicio_cds: int | None = Field(
        default=None,
        ge=1,
        description="Posición inicial de la CDS en la secuencia de referencia."
    )

    fin_cds: int | None = Field(
        default=None,
        ge=1,
        description="Posición final de la CDS en la secuencia de referencia."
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

            if self.marco_lectura is not None:
                raise ValueError(
                    "El método primer_atg determina el marco "
                    "a partir del ATG identificado."
                )

        elif self.metodo_cds == "refseq":

            if self.inicio_cds is not None or self.fin_cds is not None:
                raise ValueError(
                    "El método RefSeq obtiene las coordenadas "
                    "desde la anotación del transcrito."
                )

        return self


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
    experimental.

    Análisis básico:
    - Alineamiento global.
    - Sustituciones.
    - Inserciones.
    - Deleciones.

    Análisis avanzado:
    - Identificación de CDS.
    - Traducción de secuencias.
    - Comparación de proteínas.
    - Interpretación de consecuencias moleculares.

    Requiere autenticación mediante JWT.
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
