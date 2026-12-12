import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.core.dependencies import get_current_user
from app.models.user import User
from app.services.ncbi import (
    buscar_genes,
    obtener_cds_refseq,
    obtener_detalle_genomico,
    obtener_proteinas_refseq_vinculadas,
    obtener_secuencia_mrna,
    obtener_secuencias_proteinas,
)
from app.services.uniprot import obtener_anotaciones_proteinas

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/ncbi",
    tags=["Consulta NCBI"]
)


# ============================================================
# UTILIDAD: traducción uniforme de errores
# ============================================================

def ejecutar(funcion, *args, **kwargs):
    """
    ValueError  -> 400 (datos de entrada no válidos)
    RuntimeError -> 502 (fallo de NCBI o UniProt)
    Otro error  -> 500 (se registra con traza y no se expone)
    """
    try:
        return funcion(*args, **kwargs)

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except RuntimeError as error:
        raise HTTPException(status_code=502, detail=str(error))

    except Exception:
        logger.exception("Error inesperado en la consulta a NCBI/UniProt")
        raise HTTPException(
            status_code=500,
            detail="Ocurrió un error interno al procesar la consulta."
        )


# ============================================================
# MODELO DE ENTRADA
# ============================================================

class ConsultaGenes(BaseModel):
    termino: str = Field(
        min_length=1,
        max_length=100,
        description="GeneID, símbolo o nombre del gen"
    )

    taxid: str = Field(
        default="9606",
        pattern=r"^[0-9]{1,10}$",
        description="Identificador taxonómico del organismo"
    )

    max_resultados: int = Field(
        default=10,
        ge=1,
        le=20,
        description="Cantidad máxima de coincidencias"
    )


# ============================================================
# ENDPOINTS
# ============================================================

@router.post("/genes")
def buscar_informacion_genetica(
    consulta: ConsultaGenes,
    usuario: User = Depends(get_current_user)
):
    """
    Busca genes por identificador, símbolo o nombre.
    Homo sapiens es el organismo predeterminado.
    Requiere autenticación JWT.
    """
    resultados = ejecutar(
        buscar_genes,
        termino=consulta.termino,
        taxid=consulta.taxid,
        max_resultados=consulta.max_resultados
    )

    return {
        "mensaje": (
            "Consulta realizada correctamente."
            if resultados
            else "No se encontraron genes para la búsqueda."
        ),
        "termino_busqueda": consulta.termino,
        "taxid": consulta.taxid,
        "total_encontrados": len(resultados),
        "resultados": resultados
    }


@router.get("/genes/{gene_id}/detalle")
def consultar_detalle_gen(
    gene_id: str,
    usuario: User = Depends(get_current_user)
):
    """Información genómica ampliada de un gen. Requiere JWT."""
    resultado = ejecutar(obtener_detalle_genomico, gene_id)

    return {
        "mensaje": "Detalle genómico recuperado correctamente.",
        "resultado": resultado
    }


@router.get("/genes/{gene_id}/proteinas/secuencias")
def consultar_secuencias_proteinas(
    gene_id: str,
    usuario: User = Depends(get_current_user)
):
    """Secuencias FASTA de las proteínas RefSeq de un gen. Requiere JWT."""
    resultado = ejecutar(obtener_secuencias_proteinas, gene_id)

    return {
        "mensaje": "Secuencias proteicas recuperadas correctamente.",
        "resultado": resultado
    }


def _anotaciones_de_gen(gene_id: str) -> dict:
    # Solo se necesita ELink, no todo el detalle genómico.
    proteinas = obtener_proteinas_refseq_vinculadas(gene_id)
    accesiones = [p["accesion"] for p in proteinas]

    # Genes sin proteínas (p. ej. ARN no codificantes): resultado vacío,
    # no un error.
    if not accesiones:
        return {
            "resumen": {
                "total_refseq": 0,
                "total_correspondencias": 0,
                "total_accesiones_refseq_con_correspondencia": 0,
                "total_proteinas_anotadas": 0,
                "total_proteinas_revisadas": 0,
                "total_proteinas_no_revisadas": 0,
                "total_sin_correspondencia": 0,
                "total_errores_consulta": 0,
            },
            "anotaciones": [],
            "correspondencias": [],
            "accesiones_sin_correspondencia": [],
            "errores": [],
            "fuente": "NCBI RefSeq y UniProtKB",
        }

    return obtener_anotaciones_proteinas(accesiones)


@router.get("/genes/{gene_id}/proteinas/anotaciones")
def consultar_anotaciones_proteinas(
    gene_id: str,
    usuario: User = Depends(get_current_user)
):
    """Anotaciones funcionales de UniProtKB para un gen. Requiere JWT."""
    resultado = ejecutar(_anotaciones_de_gen, gene_id)

    return {
        "mensaje": "Anotaciones proteicas recuperadas correctamente.",
        "gene_id": gene_id,
        "resultado": resultado
    }


@router.get("/transcritos/{accesion}/secuencia")
def consultar_secuencia_mrna(
    accesion: str,
    usuario: User = Depends(get_current_user)
):
    """Secuencia FASTA de un transcrito RefSeq mRNA. Requiere JWT."""
    resultado = ejecutar(obtener_secuencia_mrna, accesion)

    return {
        "mensaje": "Secuencia de mRNA recuperada correctamente.",
        "resultado": resultado
    }


@router.get("/transcritos/{accesion}/cds")
def consultar_cds_transcrito(
    accesion: str,
    margen: int | None = Query(
        default=None,
        ge=0,
        le=1000,
        description=(
            "Si se indica, recorta la secuencia a la CDS más este margen "
            "(en nucleótidos) a cada lado."
        )
    ),
    usuario: User = Depends(get_current_user)
):
    """
    Secuencia de un mRNA RefSeq y coordenadas de su CDS, listas para el
    modo manual del detector de variantes (1-based e inclusivas).
    Requiere JWT.
    """
    resultado = ejecutar(obtener_cds_refseq, accesion, margen)

    return {
        "mensaje": "CDS del transcrito recuperada correctamente.",
        "resultado": resultado
    }