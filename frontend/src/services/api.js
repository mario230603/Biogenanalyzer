const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

const CLAVE_TOKEN = 'access_token'

// ==========================================================
// UTILIDADES
// ==========================================================

// Pydantic añade "Value error, " a los mensajes de los validadores.
function limpiarMensaje(texto) {
  return String(texto ?? '').replace(/^Value error,\s*/i, '')
}

function extraerMensaje(datos, estado) {
  const detalle = datos?.detail

  if (Array.isArray(detalle)) {
    const mensajes = detalle
      .map((e) => limpiarMensaje(e?.msg))
      .filter(Boolean)
    if (mensajes.length > 0) return mensajes.join(' ')
  }

  if (typeof detalle === 'string' && detalle.trim()) {
    return detalle
  }

  if (estado === 401) return 'Tu sesión no es válida o ha expirado.'
  if (estado === 429) return 'Demasiadas solicitudes. Espera un momento.'
  if (estado >= 500) return 'Error interno del servidor. Inténtalo más tarde.'

  return 'Ocurrió un error al comunicarse con el servidor'
}

// Cabecera de autorización. Si no hay token no se envía "Bearer null".
function conToken() {
  const token = sessionStorage.getItem(CLAVE_TOKEN)
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// ==========================================================
// SOLICITUD BASE
// ==========================================================

async function solicitar(endpoint, opciones = {}) {
  let respuesta

  try {
    respuesta = await fetch(`${API_URL}${endpoint}`, {
      ...opciones,
      headers: {
        'Content-Type': 'application/json',
        ...opciones.headers,
      },
    })
  } catch {
    // fetch solo lanza excepción si no hay red o el servidor no responde.
    throw new Error(
      'No se pudo conectar con el servidor. Verifica tu conexión.'
    )
  }

  const datos = await respuesta.json().catch(() => ({}))

  if (!respuesta.ok) {
    // Token rechazado: se limpia y se avisa para que la app redirija al login.
    // Se ignora el 401 del login (credenciales incorrectas, sin token enviado).
    if (respuesta.status === 401 && opciones.headers?.Authorization) {
      sessionStorage.removeItem(CLAVE_TOKEN)
      window.dispatchEvent(new Event('sesion-expirada'))
    }

    const error = new Error(extraerMensaje(datos, respuesta.status))
    error.status = respuesta.status
    throw error
  }

  return datos
}

// ==========================================================
// AUTENTICACIÓN
// ==========================================================

export function registrarUsuario(datosUsuario) {
  return solicitar('/auth/register', {
    method: 'POST',
    body: JSON.stringify(datosUsuario),
  })
}

export function iniciarSesion(credenciales) {
  return solicitar('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credenciales),
  })
}

// Consultar los datos del usuario que inició sesión
export function obtenerUsuarioActual(token) {
  return solicitar('/auth/me', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

// ==========================================================
// NCBI
// ==========================================================

// Consultar genes en NCBI
export function buscarGenes(datosBusqueda) {
  return solicitar('/ncbi/genes', {
    method: 'POST',
    headers: conToken(),
    body: JSON.stringify(datosBusqueda),
  })
}

// Consultar las secuencias proteicas de un gen
export function obtenerSecuenciasProteinas(geneId) {
  return solicitar(`/ncbi/genes/${geneId}/proteinas/secuencias`, {
    method: 'GET',
    headers: conToken(),
  })
}

export function obtenerDetalleGenomico(geneId) {
  return solicitar(`/ncbi/genes/${geneId}/detalle`, {
    method: 'GET',
    headers: conToken(),
  })
}

export function obtenerAnotacionesProteinas(geneId) {
  return solicitar(`/ncbi/genes/${geneId}/proteinas/anotaciones`, {
    method: 'GET',
    headers: conToken(),
  })
}

// Consultar la secuencia de mRNA de un transcrito RefSeq
export function obtenerSecuenciaMrna(accesion) {
  return solicitar(
    `/ncbi/transcritos/${encodeURIComponent(accesion)}/secuencia`,
    {
      method: 'GET',
      headers: conToken(),
    }
  )
}

// Consultar la CDS de un transcrito RefSeq (coordenadas para el detector).
// Si se indica `margen`, la secuencia se recorta a la CDS ± margen nucleótidos.
export function obtenerCdsRefseq(accesion, margen) {
  const consulta = Number.isInteger(margen) ? `?margen=${margen}` : ''

  return solicitar(
    `/ncbi/transcritos/${encodeURIComponent(accesion)}/cds${consulta}`,
    {
      method: 'GET',
      headers: conToken(),
    }
  )
}

// ==========================================================
// MACHINE LEARNING
// ==========================================================

// Realizar predicción de diabetes mediante Machine Learning
export function predecirDiabetes(datosPrediccion) {
  return solicitar('/api/diabetes/predict', {
    method: 'POST',
    headers: conToken(),
    body: JSON.stringify(datosPrediccion),
  })
}

// ==========================================================
// VARIANTES GENÉTICAS
// ==========================================================

// Realizar análisis de variantes genéticas.
// Devuelve directamente el objeto "resultado" de la respuesta.
export function analizarVariantes(
  secuenciaReferencia,
  secuenciaMuestra,
  opciones = {}
) {
  return solicitar('/api/variantes/analizar', {
    method: 'POST',
    headers: conToken(),
    body: JSON.stringify({
      secuencia_referencia: secuenciaReferencia,
      secuencia_muestra: secuenciaMuestra,
      ...opciones,
    }),
  }).then((datos) => datos.resultado)
}