import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  buscarGenes,
  obtenerSecuenciasProteinas,
  obtenerDetalleGenomico,
  obtenerAnotacionesProteinas,
  obtenerSecuenciaMrna,
  obtenerCdsRefseq,
} from '../services/api'

// ==================================================
// CONSTANTES
// ==================================================

const REGEX_MRNA = /^(NM|XM)_\d+(\.\d+)?$/i
const LIMITE_DETECTOR = 5000 // debe coincidir con LONGITUD_MAXIMA del backend
const MARGEN_CDS = 50 // nucleótidos a cada lado al recortar a la CDS

const ORGANISMOS = [
  { taxid: '9606', nombre: 'Homo sapiens' },
  { taxid: '10090', nombre: 'Mus musculus' },
  { taxid: '10116', nombre: 'Rattus norvegicus' },
  { taxid: '7227', nombre: 'Drosophila melanogaster' },
  { taxid: '4932', nombre: 'Saccharomyces cerevisiae' },
]

const COLORES_TIPO = {
  Domain: '#0d6efd',
  Region: '#6f42c1',
  Motif: '#d63384',
  'Active site': '#dc3545',
  'Binding site': '#fd7e14',
  Transmembrane: '#198754',
  Signal: '#20c997',
}

// ==================================================
// UTILIDADES
// ==================================================

function obtenerResultado(respuesta) {
  return respuesta?.resultado || respuesta
}

function obtenerMensajeError(error, mensajePredeterminado) {
  return error?.message || mensajePredeterminado
}

// true = Swiss-Prot, false = TrEMBL, null = no especificado
function estadoRevision(proteina) {
  if (typeof proteina?.es_revisada === 'boolean') return proteina.es_revisada

  const tipo = String(proteina?.tipo_entrada || '').toLowerCase()
  const estado = String(proteina?.estado_revision || '').toLowerCase()

  if (tipo.includes('trembl') || estado.includes('no revisada')) return false
  if (tipo.includes('swiss-prot') || estado.includes('revisada')) return true
  return null
}

function etiquetaRevision(proteina, corta = false) {
  const r = estadoRevision(proteina)
  if (r === true) return corta ? 'Swiss-Prot' : 'Swiss-Prot · Revisada'
  if (r === false) return corta ? 'TrEMBL' : 'TrEMBL · No revisada'
  return corta ? 'Sin especificar' : 'Estado de revisión no especificado'
}

function colorRevision(proteina) {
  const r = estadoRevision(proteina)
  if (r === true) return 'bg-success'
  if (r === false) return 'bg-warning text-dark'
  return 'bg-secondary'
}

function descargarTexto(nombre, contenido) {
  const url = URL.createObjectURL(
    new Blob([contenido], { type: 'text/plain;charset=utf-8' })
  )
  const enlace = Object.assign(document.createElement('a'), {
    href: url,
    download: nombre,
  })
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function copiarAlPortapapeles(texto) {
  if (!navigator.clipboard?.writeText) {
    throw new Error('El navegador no permite acceder al portapapeles.')
  }
  await navigator.clipboard.writeText(texto)
}

function normalizarCategoriaGO(termino) {
  const codigo = String(termino?.codigo_categoria || '').toUpperCase()
  if (['F', 'P', 'C'].includes(codigo)) return codigo

  const cat = String(termino?.categoria || '').toLowerCase()
  if (/funci|molecular/.test(cat)) return 'F'
  if (/proceso|biolog/.test(cat)) return 'P'
  if (/componente|cellular/.test(cat)) return 'C'
  return 'OTRO'
}

function formatearNumero(n) {
  return Number(n).toLocaleString('es')
}

function estadisticasNucleotidos(secuencia) {
  const conteo = { A: 0, C: 0, G: 0, T: 0, otros: 0 }
  for (const base of secuencia.toUpperCase()) {
    if (base === 'U') conteo.T += 1
    else if (base in conteo) conteo[base] += 1
    else conteo.otros += 1
  }
  const validas = conteo.A + conteo.C + conteo.G + conteo.T
  const gc = validas ? ((conteo.G + conteo.C) / validas) * 100 : 0
  return { conteo, gc }
}

function composicionAminoacidos(secuencia) {
  const conteo = {}
  for (const aa of secuencia) conteo[aa] = (conteo[aa] || 0) + 1
  return Object.entries(conteo)
    .map(([aa, n]) => ({ aa, n, pct: (n / secuencia.length) * 100 }))
    .sort((a, b) => b.n - a.n)
}

// Hook para avisos temporales junto al botón que los origina.
function useAviso(duracion = 3000) {
  const [aviso, setAviso] = useState('')
  const temporizador = useRef(null)

  const mostrar = (mensaje) => {
    setAviso(mensaje)
    window.clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(() => setAviso(''), duracion)
  }

  const limpiar = () => {
    window.clearTimeout(temporizador.current)
    setAviso('')
  }

  return [aviso, mostrar, limpiar]
}

// ==================================================
// COMPONENTES BÁSICOS
// ==================================================

function Cargando({ texto }) {
  return (
    <div className="d-flex align-items-center gap-2 text-secondary small py-3">
      <div className="spinner-border spinner-border-sm text-primary" />
      <span>{texto}</span>
    </div>
  )
}

function TarjetaDato({ icono, titulo, valor, detalle, color = 'primary' }) {
  return (
    <div className="border rounded-3 p-3 h-100 bg-white shadow-sm">
      <div className="d-flex align-items-center gap-2 small text-secondary mb-1">
        <i className={`fas ${icono} text-${color}`}></i>
        {titulo}
      </div>
      <div className="fw-bold fs-5">{valor}</div>
      <div className="small text-secondary">{detalle}</div>
    </div>
  )
}

function TextoConReferencias({ texto, limite = 360 }) {
  const [expandido, setExpandido] = useState(false)

  if (!texto) {
    return <span className="text-secondary small">No disponible.</span>
  }

  const str = String(texto)

  const idsPubmed = [
    ...new Set(
      (str.match(/PubMed:(\d+)/g) || []).map((m) => m.replace('PubMed:', ''))
    ),
  ]

  const textoLimpio = str
    .replace(/\s*\(PubMed:[^)]+\)/g, '')
    .replace(/\s+\./g, '.')
    .trim()

  const esLargo = textoLimpio.length > limite
  const visible =
    expandido || !esLargo
      ? textoLimpio
      : `${textoLimpio.slice(0, limite).trim()}...`

  return (
    <div>
      <p className="mb-2 text-dark" style={{ lineHeight: 1.65 }}>
        {visible}
      </p>

      <div className="d-flex align-items-center flex-wrap gap-2">
        {esLargo && (
          <button
            type="button"
            className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold me-2"
            onClick={() => setExpandido(!expandido)}
          >
            {expandido ? 'Mostrar menos' : 'Leer descripción completa'}
          </button>
        )}

        {idsPubmed.length > 0 && (
          <div className="d-flex align-items-center flex-wrap gap-1">
            <span className="small text-secondary me-1">Referencias:</span>

            {(expandido ? idsPubmed : idsPubmed.slice(0, 5)).map((pmid) => (
              <a
                key={pmid}
                href={`https://pubmed.ncbi.nlm.nih.gov/${pmid}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="badge bg-light text-primary border text-decoration-none"
              >
                PMID:{pmid}
              </a>
            ))}

            {!expandido && idsPubmed.length > 5 && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 small text-decoration-none"
                onClick={() => setExpandido(true)}
              >
                +{idsPubmed.length - 5} más
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ==================================================
// VISOR DE SECUENCIAS (nucleótidos o aminoácidos)
// ==================================================

function VisorSecuencia({
  secuencia,
  ancho = 60,
  consulta = '',
  rango = null, // { inicio, fin } 1-based inclusivo
  colorRango = '#fd7e14',
}) {
  const { marcadas, coincidencias } = useMemo(() => {
    const set = new Set()
    let total = 0
    const q = consulta.trim().toUpperCase()

    if (q.length >= 2) {
      const texto = secuencia.toUpperCase()
      let pos = texto.indexOf(q)
      while (pos !== -1 && total < 5000) {
        for (let i = 0; i < q.length; i += 1) set.add(pos + i)
        total += 1
        pos = texto.indexOf(q, pos + 1)
      }
    }
    return { marcadas: set, coincidencias: total }
  }, [secuencia, consulta])

  const enRango = (i) =>
    rango && i + 1 >= Number(rango.inicio) && i + 1 <= Number(rango.fin)

  const lineas = []
  for (let i = 0; i < secuencia.length; i += ancho) lineas.push(i)

  const hayBusqueda = consulta.trim().length >= 2

  return (
    <div>
      {hayBusqueda && (
        <div className="small mb-2">
          <span
            className={`badge ${coincidencias ? 'bg-warning text-dark' : 'bg-secondary'}`}
          >
            {coincidencias} coincidencia(s)
          </span>
        </div>
      )}

      <div
        className="bg-dark text-light rounded-3 p-3 font-monospace"
        style={{ fontSize: '0.82rem', lineHeight: 1.9, maxHeight: 320, overflow: 'auto' }}
      >
        {lineas.map((inicio) => {
          const fin = Math.min(inicio + ancho, secuencia.length)

          // Líneas sin resaltado: texto plano (rápido con secuencias largas).
          let resaltada = false
          for (let i = inicio; i < fin; i += 1) {
            if (marcadas.has(i) || enRango(i)) {
              resaltada = true
              break
            }
          }

          const bloques = []
          for (let b = inicio; b < fin; b += 10) {
            const trozoFin = Math.min(b + 10, fin)

            bloques.push(
              <span key={b} className="me-2">
                {resaltada
                  ? [...secuencia.slice(b, trozoFin)].map((letra, k) => {
                      const i = b + k
                      const porBusqueda = marcadas.has(i)
                      const porRango = enRango(i)

                      if (!porBusqueda && !porRango) return letra

                      return (
                        <span
                          key={i}
                          style={{
                            backgroundColor: porBusqueda ? '#ffc107' : colorRango,
                            color: porBusqueda ? '#000' : '#fff',
                            borderRadius: 3,
                            fontWeight: 700,
                          }}
                        >
                          {letra}
                        </span>
                      )
                    })
                  : secuencia.slice(b, trozoFin)}
              </span>
            )
          }

          return (
            <div key={inicio} className="d-flex gap-2 text-nowrap">
              <span
                className="text-secondary text-end user-select-none"
                style={{ minWidth: '4em' }}
              >
                {inicio + 1}
              </span>
              <span>{bloques}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ==================================================
// MAPA VISUAL DE DOMINIOS
// ==================================================

function MapaDominios({ caracteristicas, longitud, seleccion, onSeleccionar }) {
  const items = caracteristicas
    .map((c, i) => ({
      ...c,
      indice: i,
      ini: Number(c.inicio),
      fin: Number(c.fin),
    }))
    .filter((c) => Number.isFinite(c.ini) && Number.isFinite(c.fin) && longitud)

  if (!items.length) return null

  // Asigna cada elemento a una "pista" para que no se solapen visualmente.
  const pistas = []
  const colocados = items.map((c) => {
    let p = pistas.findIndex((ultimoFin) => c.ini > ultimoFin)
    if (p === -1) {
      p = pistas.length
      pistas.push(c.fin)
    } else {
      pistas[p] = c.fin
    }
    return { ...c, pista: p }
  })

  const altoPista = 22
  const alto = Math.min(pistas.length, 8) * altoPista + 8

  return (
    <div className="mb-3">
      <div className="small text-secondary mb-1">
        Mapa de la proteína (1 – {longitud} aa). Haz clic en un elemento para
        seleccionarlo.
      </div>

      <div
        className="position-relative bg-light border rounded"
        style={{ height: alto, overflow: 'hidden' }}
      >
        {colocados
          .filter((c) => c.pista < 8)
          .map((c) => {
            const izquierda = ((c.ini - 1) / longitud) * 100
            const ancho = Math.max(((c.fin - c.ini + 1) / longitud) * 100, 0.6)
            const activo = seleccion === c.indice

            return (
              <button
                key={c.indice}
                type="button"
                title={`${c.tipo}: ${c.nombre || 'N/D'} (${c.ini}–${c.fin})`}
                onClick={() => onSeleccionar(activo ? null : c.indice)}
                className="position-absolute border-0 p-0"
                style={{
                  left: `${izquierda}%`,
                  width: `${ancho}%`,
                  top: 4 + c.pista * altoPista,
                  height: altoPista - 4,
                  backgroundColor: COLORES_TIPO[c.tipo] || '#6c757d',
                  opacity: seleccion === null || activo ? 1 : 0.35,
                  outline: activo ? '2px solid #000' : 'none',
                  borderRadius: 4,
                }}
                aria-label={`${c.tipo} ${c.nombre || ''} posiciones ${c.ini} a ${c.fin}`}
              />
            )
          })}
      </div>

      <div className="d-flex flex-wrap gap-3 mt-2 small">
        {[...new Set(items.map((c) => c.tipo))].map((tipo) => (
          <span key={tipo}>
            <span
              className="d-inline-block rounded me-1"
              style={{
                width: 12,
                height: 12,
                backgroundColor: COLORES_TIPO[tipo] || '#6c757d',
              }}
            ></span>
            {tipo}
          </span>
        ))}
      </div>
    </div>
  )
}

// ==================================================
// GENE ONTOLOGY
// ==================================================

function SeccionGeneOntology({ terminos = [] }) {
  const [filtro, setFiltro] = useState('')

  const grupos = useMemo(() => {
    const q = filtro.trim().toLowerCase()

    const filtrados = q
      ? terminos.filter(
          (t) =>
            String(t.termino || '').toLowerCase().includes(q) ||
            String(t.id || '').toLowerCase().includes(q)
        )
      : terminos

    const por = (cat) => filtrados.filter((t) => normalizarCategoriaGO(t) === cat)

    return [
      { titulo: 'Función molecular', items: por('F'), color: 'primary' },
      { titulo: 'Proceso biológico', items: por('P'), color: 'success' },
      { titulo: 'Componente celular', items: por('C'), color: 'info' },
      { titulo: 'Sin categoría', items: por('OTRO'), color: 'secondary' },
    ].filter((g) => g.items.length > 0 || g.titulo !== 'Sin categoría')
  }, [terminos, filtro])

  if (!terminos.length) {
    return (
      <p className="text-secondary small mb-0">
        No hay términos Gene Ontology registrados.
      </p>
    )
  }

  return (
    <div>
      <div className="mb-3" style={{ maxWidth: 360 }}>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Filtrar términos GO por nombre o código..."
          aria-label="Filtrar términos Gene Ontology"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
        />
      </div>

      <div className="row g-3">
        {grupos.map((g) => (
          <div key={g.titulo} className={`col-12 ${grupos.length > 3 ? 'col-lg-3' : 'col-lg-4'}`}>
            <div className="border rounded-3 p-3 h-100 bg-light">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="fw-bold small">{g.titulo}</span>
                <span className={`badge bg-${g.color}`}>{g.items.length}</span>
              </div>

              <div style={{ maxHeight: 260, overflowY: 'auto' }}>
                {g.items.length > 0 ? (
                  <ul className="list-unstyled mb-0 small">
                    {g.items.map((go, i) => (
                      <li key={`${go.id}-${i}`} className="py-1 border-bottom">
                        <a
                          href={`https://amigo.geneontology.org/amigo/term/${go.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-monospace text-decoration-none me-2"
                        >
                          {go.id}
                        </a>
                        <span>{go.termino}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-secondary small">Sin coincidencias.</span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ==================================================
// PANEL UNIPROT
// ==================================================

function PanelAnotacionUniProt({ proteina }) {
  const [subTab, setSubTab] = useState('dominios')
  const [seleccion, setSeleccion] = useState(null)
  const [filtroTipo, setFiltroTipo] = useState('todos')
  const [verSecuencia, setVerSecuencia] = useState(false)

  if (!proteina) return null

  const caracteristicas = Array.isArray(proteina.caracteristicas)
    ? proteina.caracteristicas
    : []

  const tipos = [...new Set(caracteristicas.map((c) => c.tipo).filter(Boolean))]

  const visibles = caracteristicas
    .map((c, i) => ({ ...c, indice: i }))
    .filter((c) => filtroTipo === 'todos' || c.tipo === filtroTipo)

  const elegida = seleccion !== null ? caracteristicas[seleccion] : null

  const pestañas = [
    { id: 'dominios', texto: `Dominios y regiones (${caracteristicas.length})` },
    { id: 'go', texto: `Gene Ontology (${proteina.terminos_go?.length || 0})` },
    { id: 'funcion', texto: 'Función bioquímica' },
  ]

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 border-bottom pb-3 mb-3">
        <div>
          <div className="d-flex align-items-center flex-wrap gap-2">
            <h5 className="fw-bold mb-0">
              <a
                href={`https://www.uniprot.org/uniprotkb/${proteina.accesion_uniprot}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-decoration-none"
              >
                {proteina.accesion_uniprot}
              </a>
            </h5>
            <span className="text-secondary font-monospace small">
              ({proteina.identificador})
            </span>
            <span className="badge bg-light text-dark border">
              {proteina.longitud} aa
            </span>
          </div>

          <div className="text-dark fw-semibold mt-1">
            {proteina.nombre_proteina || 'Nombre no disponible'}
          </div>

          <div className="small text-secondary">
            {proteina.nombre_gen && <>Gen: <strong>{proteina.nombre_gen}</strong> · </>}
            {proteina.organismo && <em>{proteina.organismo}</em>}
          </div>
        </div>

        <span className={`badge ${colorRevision(proteina)} px-3 py-2`}>
          {etiquetaRevision(proteina)}
        </span>
      </div>

      {proteina.accesiones_refseq?.length > 0 && (
        <div className="small mb-3">
          <span className="text-secondary fw-semibold me-2">RefSeq asociadas:</span>
          {proteina.accesiones_refseq.map((a) => (
            <span key={a} className="badge bg-light text-dark border fw-normal font-monospace me-1">
              {a}
            </span>
          ))}
        </div>
      )}

      {proteina.localizacion_subcelular?.length > 0 && (
        <div className="mb-3">
          <div className="small fw-semibold text-secondary mb-2">
            Localización subcelular
          </div>
          <div className="d-flex flex-wrap gap-2">
            {proteina.localizacion_subcelular.map((loc, i) => (
              <span key={i} className="badge bg-light text-dark border fw-normal px-2 py-1">
                <i className="fas fa-map-marker-alt text-primary me-1"></i>
                {loc}
              </span>
            ))}
          </div>
        </div>
      )}

      <ul className="nav nav-pills mb-3 gap-1">
        {pestañas.map((p) => (
          <li className="nav-item" key={p.id}>
            <button
              type="button"
              className={`nav-link py-1 px-3 ${subTab === p.id ? 'active' : 'bg-light text-dark'}`}
              onClick={() => setSubTab(p.id)}
            >
              {p.texto}
            </button>
          </li>
        ))}
      </ul>

      {subTab === 'dominios' && (
        <>
          {caracteristicas.length === 0 ? (
            <p className="text-secondary small mb-0">
              Sin características estructurales anotadas.
            </p>
          ) : (
            <>
              <MapaDominios
                caracteristicas={caracteristicas}
                longitud={Number(proteina.longitud)}
                seleccion={seleccion}
                onSeleccionar={setSeleccion}
              />

              <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                <label htmlFor="filtro-tipo" className="small text-secondary mb-0">
                  Tipo:
                </label>
                <select
                  id="filtro-tipo"
                  className="form-select form-select-sm w-auto"
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value)}
                >
                  <option value="todos">Todos ({caracteristicas.length})</option>
                  {tipos.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>

                {proteina.secuencia && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary ms-auto"
                    onClick={() => setVerSecuencia(!verSecuencia)}
                  >
                    <i className="fas fa-align-left me-1"></i>
                    {verSecuencia ? 'Ocultar secuencia' : 'Ver secuencia con la región'}
                  </button>
                )}
              </div>

              <div className="table-responsive" style={{ maxHeight: 280, overflowY: 'auto' }}>
                <table className="table table-sm table-hover align-middle mb-0">
                  <thead className="table-light sticky-top">
                    <tr>
                      <th>Tipo</th>
                      <th>Descripción</th>
                      <th className="text-end">Posición (aa)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((c) => (
                      <tr
                        key={c.indice}
                        onClick={() => setSeleccion(seleccion === c.indice ? null : c.indice)}
                        className={seleccion === c.indice ? 'table-active' : ''}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <span
                            className="badge"
                            style={{ backgroundColor: COLORES_TIPO[c.tipo] || '#6c757d' }}
                          >
                            {c.tipo || 'N/D'}
                          </span>
                        </td>
                        <td className="small">{c.nombre || 'N/D'}</td>
                        <td className="text-end font-monospace small text-nowrap">
                          {c.inicio ?? '?'} – {c.fin ?? '?'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {verSecuencia && proteina.secuencia && (
                <div className="mt-3">
                  <VisorSecuencia
                    secuencia={proteina.secuencia}
                    ancho={50}
                    rango={elegida ? { inicio: elegida.inicio, fin: elegida.fin } : null}
                    colorRango={COLORES_TIPO[elegida?.tipo] || '#fd7e14'}
                  />
                  {!elegida && (
                    <div className="small text-secondary mt-1">
                      Selecciona un elemento del mapa o de la tabla para resaltarlo.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      {subTab === 'go' && <SeccionGeneOntology terminos={proteina.terminos_go || []} />}

      {subTab === 'funcion' && (
        <div className="d-flex flex-column gap-3">
          {proteina.funciones?.length > 0 ? (
            proteina.funciones.map((fn, i) => (
              <TextoConReferencias key={i} texto={fn} limite={450} />
            ))
          ) : (
            <p className="text-secondary small mb-0">
              No hay una función bioquímica anotada para esta entrada.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

// ==================================================
// COMPONENTE PRINCIPAL
// ==================================================

export default function Ncbi() {
  const navigate = useNavigate()

  const [termino, setTermino] = useState('')
  const [taxid, setTaxid] = useState('9606')
  const [mostrarAvisos, setMostrarAvisos] = useState(false)

  const [resultados, setResultados] = useState([])
  const [genSeleccionado, setGenSeleccionado] = useState(null)
  const [pestaña, setPestaña] = useState('genoma')

  // Evita que respuestas tardías sobrescriban el gen activo.
  const idConsulta = useRef(0)

  const [detalleGenomico, setDetalleGenomico] = useState(null)
  const [cargandoGenoma, setCargandoGenoma] = useState(false)
  const [errorGenoma, setErrorGenoma] = useState('')

  const [secuencias, setSecuencias] = useState([])
  const [cargandoSecuencias, setCargandoSecuencias] = useState(false)
  const [errorSecuencias, setErrorSecuencias] = useState('')
  const [accesionSecuenciaActiva, setAccesionSecuenciaActiva] = useState('')
  const [busquedaProteina, setBusquedaProteina] = useState('')

  const [accesionMrnaActiva, setAccesionMrnaActiva] = useState('')
  const [secuenciaMrna, setSecuenciaMrna] = useState(null)
  const [cargandoMrna, setCargandoMrna] = useState(false)
  const [errorMrna, setErrorMrna] = useState('')
  const [busquedaMrna, setBusquedaMrna] = useState('')
  const [enviandoDetector, setEnviandoDetector] = useState(false)

  const [anotaciones, setAnotaciones] = useState(null)
  const [cargandoUniprot, setCargandoUniprot] = useState(false)
  const [errorUniprot, setErrorUniprot] = useState('')
  const [accesionUniprotActiva, setAccesionUniprotActiva] = useState('')

  const [cargandoBusqueda, setCargandoBusqueda] = useState(false)
  const [error, setError] = useState('')

  const [avisoMrna, mostrarAvisoMrna, limpiarAvisoMrna] = useAviso()
  const [avisoProteina, mostrarAvisoProteina, limpiarAvisoProteina] = useAviso()

  // --------------------------------------------------
  // REINICIO DE LA FICHA
  // --------------------------------------------------

  function reiniciarFicha() {
    setDetalleGenomico(null)
    setSecuencias([])
    setAccesionSecuenciaActiva('')
    setBusquedaProteina('')
    setAnotaciones(null)
    setAccesionUniprotActiva('')

    setAccesionMrnaActiva('')
    setSecuenciaMrna(null)
    setBusquedaMrna('')
    setEnviandoDetector(false)

    setCargandoGenoma(false)
    setCargandoSecuencias(false)
    setCargandoUniprot(false)
    setCargandoMrna(false)

    setErrorGenoma('')
    setErrorSecuencias('')
    setErrorUniprot('')
    setErrorMrna('')

    limpiarAvisoMrna()
    limpiarAvisoProteina()
  }

  // --------------------------------------------------
  // BÚSQUEDA
  // --------------------------------------------------

  async function manejarBusqueda(e) {
    e.preventDefault()

    const consultaActual = ++idConsulta.current

    setError('')
    setResultados([])
    setGenSeleccionado(null)
    reiniciarFicha()

    if (!termino.trim()) {
      setError('Escribe un GeneID, símbolo o nombre de gen.')
      return
    }

    try {
      setCargandoBusqueda(true)

      const res = await buscarGenes({
        termino: termino.trim(),
        taxid,
        max_resultados: 10,
      })

      if (consultaActual !== idConsulta.current) return

      // Descarta los GeneID que NCBI no reconoce.
      const lista = (res?.resultados || []).filter((g) => g.encontrado !== false)
      setResultados(lista)

      if (!lista.length) {
        setError('No se encontraron genes con ese término.')
      } else if (lista.length === 1) {
        // seleccionarGen incrementa idConsulta, así que el "finally" ya no
        // apagaría el indicador: se apaga aquí antes de abrir la ficha.
        setCargandoBusqueda(false)
        seleccionarGen(lista[0])
      }
    } catch (err) {
      if (consultaActual === idConsulta.current) {
        setError(obtenerMensajeError(err, 'No fue posible realizar la búsqueda.'))
      }
    } finally {
      if (consultaActual === idConsulta.current) {
        setCargandoBusqueda(false)
      }
    }
  }

  // --------------------------------------------------
  // SELECCIÓN DE GEN (carga progresiva e independiente)
  // --------------------------------------------------

  function seleccionarGen(gen) {
    const consultaActual = ++idConsulta.current

    setError('')
    setGenSeleccionado(gen)
    setPestaña('genoma')
    reiniciarFicha()

    setCargandoGenoma(true)
    setCargandoSecuencias(true)
    setCargandoUniprot(true)

    obtenerDetalleGenomico(gen.gene_id)
      .then((res) => {
        if (consultaActual !== idConsulta.current) return

        const datos = obtenerResultado(res)
        setDetalleGenomico(datos)

        const compatibles = (datos?.transcritos || []).filter((t) =>
          REGEX_MRNA.test(t.accesion || '')
        )
        const preferido =
          compatibles.find((t) => t.accesion.toUpperCase().startsWith('NM_')) ||
          compatibles[0]

        setAccesionMrnaActiva(preferido?.accesion || '')
      })
      .catch((err) => {
        if (consultaActual !== idConsulta.current) return
        setErrorGenoma(
          obtenerMensajeError(err, 'No fue posible recuperar la información genómica de NCBI.')
        )
      })
      .finally(() => {
        if (consultaActual === idConsulta.current) setCargandoGenoma(false)
      })

    obtenerSecuenciasProteinas(gen.gene_id)
      .then((res) => {
        if (consultaActual !== idConsulta.current) return
        const lista = obtenerResultado(res)?.secuencias || []
        setSecuencias(lista)
        if (lista.length > 0) setAccesionSecuenciaActiva(lista[0].accesion)
      })
      .catch((err) => {
        if (consultaActual !== idConsulta.current) return
        setErrorSecuencias(
          obtenerMensajeError(err, 'No fue posible recuperar las secuencias proteicas de NCBI.')
        )
      })
      .finally(() => {
        if (consultaActual === idConsulta.current) setCargandoSecuencias(false)
      })

    obtenerAnotacionesProteinas(gen.gene_id)
      .then((res) => {
        if (consultaActual !== idConsulta.current) return
        const datos = obtenerResultado(res)
        setAnotaciones(datos)

        const lista = datos?.anotaciones || []
        if (lista.length > 0) {
          const revisada = lista.find((p) => estadoRevision(p) === true)
          setAccesionUniprotActiva((revisada || lista[0]).accesion_uniprot)
        }
      })
      .catch((err) => {
        if (consultaActual !== idConsulta.current) return
        setErrorUniprot(
          obtenerMensajeError(err, 'No fue posible recuperar las anotaciones de UniProtKB.')
        )
      })
      .finally(() => {
        if (consultaActual === idConsulta.current) setCargandoUniprot(false)
      })
  }

  function volverAResultados() {
    idConsulta.current += 1
    setGenSeleccionado(null)
    reiniciarFicha()
  }

  // --------------------------------------------------
  // mRNA
  // --------------------------------------------------

  async function consultarMrna(accesion = accesionMrnaActiva) {
    if (!accesion) {
      setErrorMrna('Selecciona un transcrito de mRNA válido.')
      return
    }

    const consultaActual = idConsulta.current

    setCargandoMrna(true)
    setErrorMrna('')
    setSecuenciaMrna(null)
    setBusquedaMrna('')
    limpiarAvisoMrna()

    try {
      const respuesta = await obtenerSecuenciaMrna(accesion)
      if (consultaActual !== idConsulta.current) return
      setSecuenciaMrna(obtenerResultado(respuesta))
    } catch (err) {
      if (consultaActual !== idConsulta.current) return
      setErrorMrna(
        obtenerMensajeError(err, 'No fue posible recuperar la secuencia de mRNA desde NCBI.')
      )
    } finally {
      if (consultaActual === idConsulta.current) setCargandoMrna(false)
    }
  }

  function elegirTranscrito(accesion) {
    setAccesionMrnaActiva(accesion)
    setSecuenciaMrna(null)
    setErrorMrna('')
    setBusquedaMrna('')
    limpiarAvisoMrna()
  }

  async function copiarMrna() {
    if (!secuenciaMrna?.fasta) return
    try {
      await copiarAlPortapapeles(secuenciaMrna.fasta)
      mostrarAvisoMrna(`FASTA de ${secuenciaMrna.accesion_solicitada} copiado.`)
    } catch (err) {
      mostrarAvisoMrna(obtenerMensajeError(err, 'No fue posible copiar el FASTA.'))
    }
  }

  // Envía la referencia al detector junto con las coordenadas de la CDS
  // (anotación oficial de RefSeq). Con soloCds=true recorta a la CDS ± margen.
  async function enviarAlDetector(soloCds = false) {
    if (!secuenciaMrna?.accesion_solicitada) return

    const consultaActual = idConsulta.current

    setEnviandoDetector(true)
    setErrorMrna('')

    try {
      const respuesta = await obtenerCdsRefseq(
        secuenciaMrna.accesion_solicitada,
        soloCds ? MARGEN_CDS : undefined
      )

      if (consultaActual !== idConsulta.current) return

      const datos = obtenerResultado(respuesta)

      if (datos.longitud > LIMITE_DETECTOR) {
        setErrorMrna(
          `La secuencia tiene ${formatearNumero(datos.longitud)} nt y el detector ` +
            `acepta un máximo de ${formatearNumero(LIMITE_DETECTOR)}. ` +
            'Esta CDS es demasiado larga para el detector actual.'
        )
        return
      }

      navigate('/analisis', {
        state: {
          referencia: datos.fasta,
          origen: datos.accesion,
          recortada: datos.recortada,
          cdsCompuesta: datos.cds_compuesta,
          cds: {
            inicio: datos.inicio_cds,
            fin: datos.fin_cds,
            marco: datos.marco_lectura,
          },
        },
      })
    } catch (err) {
      if (consultaActual === idConsulta.current) {
        setErrorMrna(
          obtenerMensajeError(err, 'No fue posible obtener la CDS del transcrito.')
        )
      }
    } finally {
      if (consultaActual === idConsulta.current) setEnviandoDetector(false)
    }
  }

  // --------------------------------------------------
  // PROTEÍNAS
  // --------------------------------------------------

  async function copiarSecuencia() {
    if (!secuenciaSeleccionada?.secuencia) {
      mostrarAvisoProteina('No hay una secuencia disponible para copiar.')
      return
    }
    try {
      await copiarAlPortapapeles(secuenciaSeleccionada.secuencia)
      mostrarAvisoProteina(`Secuencia ${secuenciaSeleccionada.accesion} copiada.`)
    } catch (err) {
      mostrarAvisoProteina(
        obtenerMensajeError(err, 'No fue posible copiar la secuencia.')
      )
    }
  }

  function irAUniprot(accesion) {
    setAccesionUniprotActiva(accesion)
    setPestaña('uniprot')
  }

  // --------------------------------------------------
  // DATOS DERIVADOS
  // --------------------------------------------------

  const mapaRefseqAUniprot = useMemo(() => {
    const mapa = {}
    for (const c of anotaciones?.correspondencias || []) {
      if (!mapa[c.accesion_refseq]) mapa[c.accesion_refseq] = []
      if (!mapa[c.accesion_refseq].includes(c.accesion_uniprot)) {
        mapa[c.accesion_refseq].push(c.accesion_uniprot)
      }
    }
    return mapa
  }, [anotaciones])

  // Prefiere la ubicación del ensamblaje (accesión NC_).
  const coordenadaPrincipal = useMemo(() => {
    const lista = detalleGenomico?.coordenadas_genomicas || []
    return (
      lista.find((c) => String(c.accesion_referencia || '').startsWith('NC_')) ||
      lista[0]
    )
  }, [detalleGenomico])

  const transcritosMrna = useMemo(
    () => (detalleGenomico?.transcritos || []).filter((t) => REGEX_MRNA.test(t.accesion || '')),
    [detalleGenomico]
  )

  const secuenciaSeleccionada =
    secuencias.find((s) => s.accesion === accesionSecuenciaActiva) || secuencias[0]

  const listaUniprot = anotaciones?.anotaciones || []
  const erroresUniprot = anotaciones?.errores || []

  const proteinaSeleccionada =
    listaUniprot.find((p) => p.accesion_uniprot === accesionUniprotActiva) ||
    listaUniprot[0]

  const totalRevisadas = listaUniprot.filter((p) => estadoRevision(p) === true).length
  const totalTrembl = listaUniprot.filter((p) => estadoRevision(p) === false).length

  const estadisticasMrna = useMemo(
    () => (secuenciaMrna?.secuencia ? estadisticasNucleotidos(secuenciaMrna.secuencia) : null),
    [secuenciaMrna]
  )

  const composicionProteina = useMemo(
    () =>
      secuenciaSeleccionada?.secuencia
        ? composicionAminoacidos(secuenciaSeleccionada.secuencia).slice(0, 8)
        : [],
    [secuenciaSeleccionada]
  )

  const pestañas = [
    { id: 'genoma', icono: 'fa-dna', texto: 'Genoma', cargando: cargandoGenoma },
    {
      id: 'mrna',
      icono: 'fa-stream',
      texto: 'mRNA',
      cargando: cargandoGenoma,
      cuenta: transcritosMrna.length,
    },
    {
      id: 'proteinas',
      icono: 'fa-align-left',
      texto: 'Proteínas',
      cargando: cargandoSecuencias,
      cuenta: secuencias.length,
    },
    {
      id: 'uniprot',
      icono: 'fa-microscope',
      texto: 'UniProt',
      cargando: cargandoUniprot,
      cuenta: listaUniprot.length,
    },
  ]

  // ==================================================
  // INTERFAZ
  // ==================================================

  return (
    <div>
      {/* CABECERA */}
      <div className="d-flex align-items-center gap-3 mb-4">
        <div
          className="rounded-3 d-flex align-items-center justify-content-center"
          style={{ width: 52, height: 52, backgroundColor: '#eaf2ff', color: '#174ea6', fontSize: 25 }}
        >
          <i className="fas fa-dna"></i>
        </div>
        <div>
          <h2 className="fw-bold mb-1" style={{ color: '#0b1b4d' }}>
            Explorador Genómico y Proteico
          </h2>
          <p className="text-secondary mb-0">
            Estructura génica (NCBI), secuencias RefSeq y anotación funcional
            (UniProtKB) en un solo lugar.
          </p>
        </div>
      </div>

      {/* BUSCADOR */}
      <div className="card border-0 shadow-sm mb-3">
        <div className="card-body p-4">
          <form onSubmit={manejarBusqueda} className="row g-3 align-items-end">
            <div className="col-12 col-md-6">
              <label htmlFor="termino-gen" className="form-label fw-semibold small">
                GeneID, símbolo o nombre del gen
              </label>
              <input
                id="termino-gen"
                type="text"
                className="form-control"
                placeholder="Ej: 7157, TP53, NOS2, BRCA1..."
                value={termino}
                onChange={(e) => setTermino(e.target.value)}
              />
            </div>

            <div className="col-12 col-md-4">
              <label htmlFor="organismo" className="form-label fw-semibold small">
                Organismo
              </label>
              <select
                id="organismo"
                className="form-select"
                value={taxid}
                onChange={(e) => setTaxid(e.target.value)}
              >
                {ORGANISMOS.map((o) => (
                  <option key={o.taxid} value={o.taxid}>
                    {o.nombre} ({o.taxid})
                  </option>
                ))}
              </select>
            </div>

            <div className="col-12 col-md-2">
              <button type="submit" className="btn btn-primary w-100" disabled={cargandoBusqueda}>
                {cargandoBusqueda ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2"></span>
                    Buscando
                  </>
                ) : (
                  <>
                    <i className="fas fa-search me-2"></i>
                    Buscar
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="small text-secondary mt-3">
            Ejemplos:{' '}
            {[
              { t: 'TP53', x: '9606' },
              { t: 'BRCA1', x: '9606' },
              { t: '7157', x: '9606' },
              { t: 'Trp53', x: '10090' },
            ].map((ej) => (
              <button
                key={`${ej.t}-${ej.x}`}
                type="button"
                className="btn btn-sm btn-outline-secondary py-0 me-1"
                onClick={() => {
                  setTermino(ej.t)
                  setTaxid(ej.x)
                }}
              >
                {ej.t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {/* TABLA DE RESULTADOS */}
      {resultados.length > 0 && !genSeleccionado && (
        <div className="card border-0 shadow-sm mb-4">
          <div className="card-body p-4">
            <h6 className="fw-bold mb-3">Resultados encontrados ({resultados.length})</h6>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>GeneID</th>
                    <th>Símbolo</th>
                    <th>Descripción</th>
                    <th>Organismo</th>
                    <th>Cromosoma</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {resultados.map((gen) => (
                    <tr key={gen.gene_id} style={{ cursor: 'pointer' }} onClick={() => seleccionarGen(gen)}>
                      <td className="font-monospace">{gen.gene_id}</td>
                      <td className="fw-bold">{gen.nombre}</td>
                      <td>{gen.descripcion}</td>
                      <td className="small"><em>{gen.organismo}</em></td>
                      <td>{gen.cromosoma || 'N/D'}</td>
                      <td className="text-end">
                        <button type="button" className="btn btn-sm btn-primary">
                          Analizar gen
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================
          FICHA DEL GEN
      ================================================== */}
      {genSeleccionado && (
        <div className="card border-0 shadow-sm">
          <div className="card-body p-4">
            {/* Encabezado del gen */}
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 pb-3">
              <div>
                <div className="d-flex align-items-center flex-wrap gap-2 mb-1">
                  <h3 className="fw-bold mb-0" style={{ color: '#0b1b4d' }}>
                    {detalleGenomico?.simbolo || genSeleccionado.nombre}
                  </h3>
                  <span className="badge bg-primary">GeneID: {genSeleccionado.gene_id}</span>
                  {detalleGenomico?.ubicacion_citogenetica && (
                    <span className="badge bg-light text-dark border">
                      Locus: {detalleGenomico.ubicacion_citogenetica}
                    </span>
                  )}
                  {detalleGenomico?.tipo_gen && (
                    <span className="badge bg-light text-secondary border">
                      {detalleGenomico.tipo_gen}
                    </span>
                  )}
                </div>
                <p className="text-secondary mb-0">
                  {detalleGenomico?.descripcion || genSeleccionado.descripcion} ·{' '}
                  <em>{genSeleccionado.organismo}</em>
                </p>
              </div>

              {resultados.length > 1 && (
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={volverAResultados}>
                  <i className="fas fa-arrow-left me-1"></i>
                  Volver a resultados
                </button>
              )}
            </div>

            {/* Tarjetas resumen */}
            <div className="row g-3 mb-3">
              <div className="col-6 col-lg-3">
                <TarjetaDato
                  icono="fa-map-marked-alt"
                  titulo="Ubicación genómica"
                  valor={`Chr ${coordenadaPrincipal?.cromosoma || genSeleccionado.cromosoma || 'N/D'}`}
                  detalle={
                    cargandoGenoma
                      ? 'Consultando...'
                      : coordenadaPrincipal
                        ? `${formatearNumero(coordenadaPrincipal.inicio_1_based)} – ${formatearNumero(coordenadaPrincipal.fin_1_based)} (${coordenadaPrincipal.orientacion || 'N/D'})`
                        : 'Coordenadas N/D'
                  }
                />
              </div>
              <div className="col-6 col-lg-3">
                <TarjetaDato
                  icono="fa-project-diagram"
                  titulo="Estructura génica"
                  valor={`${coordenadaPrincipal?.numero_exones ?? 'N/D'} ${coordenadaPrincipal?.numero_exones === 1 ? 'exón' : 'exones'}`}
                  detalle={`${detalleGenomico?.transcritos?.length || 0} transcritos RefSeq`}
                  color="success"
                />
              </div>
              <div className="col-6 col-lg-3">
                <TarjetaDato
                  icono="fa-align-left"
                  titulo="Proteínas RefSeq"
                  valor={cargandoSecuencias ? 'Consultando...' : `${secuencias.length}`}
                  detalle={secuenciaSeleccionada ? `Activa: ${secuenciaSeleccionada.longitud} aa` : 'NCBI Protein'}
                  color="info"
                />
              </div>
              <div className="col-6 col-lg-3">
                <TarjetaDato
                  icono="fa-microscope"
                  titulo="Entradas UniProtKB"
                  valor={cargandoUniprot ? 'Consultando...' : `${listaUniprot.length}`}
                  detalle={cargandoUniprot ? 'Mapeando RefSeq...' : `${totalRevisadas} Swiss-Prot · ${totalTrembl} TrEMBL`}
                  color="warning"
                />
              </div>
            </div>

            {/* Pestañas */}
            <ul className="nav nav-tabs mb-4" role="tablist">
              {pestañas.map((p) => (
                <li className="nav-item" key={p.id} role="presentation">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={pestaña === p.id}
                    className={`nav-link ${pestaña === p.id ? 'active fw-semibold' : ''}`}
                    onClick={() => setPestaña(p.id)}
                  >
                    <i className={`fas ${p.icono} me-2`}></i>
                    {p.texto}
                    {p.cargando ? (
                      <span className="spinner-border spinner-border-sm ms-2 text-primary"></span>
                    ) : (
                      p.cuenta !== undefined && (
                        <span className="badge bg-secondary ms-2">{p.cuenta}</span>
                      )
                    )}
                  </button>
                </li>
              ))}
            </ul>

            {/* ---------------- GENOMA ---------------- */}
            {pestaña === 'genoma' && (
              <>
                {cargandoGenoma ? (
                  <Cargando texto="Cargando coordenadas y metadatos genómicos de NCBI..." />
                ) : errorGenoma ? (
                  <div className="alert alert-warning small mb-0">
                    <strong>Error en NCBI Gene:</strong> {errorGenoma}
                  </div>
                ) : (
                  <>
                    {detalleGenomico?.resumen_funcional && (
                      <div className="mb-4">
                        <div className="small fw-semibold text-secondary mb-1">
                          Resumen del gen (NCBI RefSeq)
                        </div>
                        <TextoConReferencias texto={detalleGenomico.resumen_funcional} limite={340} />
                      </div>
                    )}

                    {detalleGenomico?.sinonimos?.length > 0 && (
                      <div className="d-flex align-items-center flex-wrap gap-2 mb-4">
                        <span className="small text-secondary fw-semibold">Sinónimos:</span>
                        {detalleGenomico.sinonimos.map((s, i) => (
                          <span key={i} className="badge bg-light text-dark border fw-normal">{s}</span>
                        ))}
                      </div>
                    )}

                    {detalleGenomico?.transcritos?.length > 0 && (
                      <details className="mb-3" open>
                        <summary className="small fw-semibold text-primary" style={{ cursor: 'pointer' }}>
                          Transcritos ({detalleGenomico.transcritos.length})
                        </summary>
                        <div className="table-responsive mt-2" style={{ maxHeight: 260, overflowY: 'auto' }}>
                          <table className="table table-sm table-bordered align-middle mb-0">
                            <thead className="table-light sticky-top">
                              <tr>
                                <th>Accesión</th>
                                <th>Variante</th>
                                <th>Tipo</th>
                                <th></th>
                              </tr>
                            </thead>
                            <tbody>
                              {detalleGenomico.transcritos.map((t, i) => (
                                <tr key={`${t.accesion}-${i}`}>
                                  <td className="font-monospace small">{t.accesion}</td>
                                  <td className="small">{t.nombre}</td>
                                  <td className="small">{t.tipo}</td>
                                  <td className="text-end">
                                    {REGEX_MRNA.test(t.accesion || '') && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary py-0"
                                        onClick={() => {
                                          elegirTranscrito(t.accesion)
                                          setPestaña('mrna')
                                          consultarMrna(t.accesion)
                                        }}
                                      >
                                        Ver mRNA
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    )}

                    {detalleGenomico?.referencias_genomicas?.length > 0 && (
                      <details>
                        <summary className="small fw-semibold text-primary" style={{ cursor: 'pointer' }}>
                          Ensamblajes y referencias genómicas ({detalleGenomico.referencias_genomicas.length})
                        </summary>
                        <div className="table-responsive mt-2">
                          <table className="table table-sm table-bordered mb-0">
                            <thead className="table-light">
                              <tr>
                                <th>Accesión</th>
                                <th>Ensamblaje</th>
                              </tr>
                            </thead>
                            <tbody>
                              {detalleGenomico.referencias_genomicas.map((r, i) => (
                                <tr key={`${r.accesion}-${i}`}>
                                  <td className="font-monospace small">{r.accesion}</td>
                                  <td className="small">{r.nombre}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    )}
                  </>
                )}
              </>
            )}

            {/* ---------------- mRNA ---------------- */}
            {pestaña === 'mrna' && (
              <>
                <p className="small text-secondary">
                  Recupera la secuencia nucleotídica de un transcrito RefSeq,
                  explórala y envíala al Detector de Variantes con la CDS ya
                  configurada.
                </p>

                {cargandoGenoma ? (
                  <Cargando texto="Esperando la información de los transcritos..." />
                ) : transcritosMrna.length === 0 ? (
                  <p className="text-secondary small mb-0">
                    No se encontraron transcritos NM_ o XM_ compatibles para este gen.
                  </p>
                ) : (
                  <>
                    <div className="row g-2 align-items-end mb-3">
                      <div className="col-12 col-lg-9">
                        <label htmlFor="transcrito" className="form-label small fw-semibold">
                          Transcrito RefSeq
                        </label>
                        <select
                          id="transcrito"
                          className="form-select"
                          value={accesionMrnaActiva}
                          disabled={cargandoMrna}
                          onChange={(e) => elegirTranscrito(e.target.value)}
                        >
                          {transcritosMrna.map((t) => (
                            <option key={t.accesion} value={t.accesion}>
                              {t.accesion} — {t.nombre || 'Transcrito RefSeq'} (
                              {t.accesion.toUpperCase().startsWith('NM_') ? 'Curado' : 'Predicho'})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-12 col-lg-3">
                        <button
                          type="button"
                          className="btn btn-primary w-100"
                          onClick={() => consultarMrna()}
                          disabled={!accesionMrnaActiva || cargandoMrna}
                        >
                          {cargandoMrna ? (
                            <>
                              <span className="spinner-border spinner-border-sm me-2"></span>
                              Consultando...
                            </>
                          ) : (
                            <>
                              <i className="fas fa-download me-2"></i>
                              Consultar mRNA
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {errorMrna && (
                      <div className="alert alert-warning small">
                        <strong>Error:</strong> {errorMrna}
                      </div>
                    )}

                    {secuenciaMrna && estadisticasMrna && (
                      <>
                        <div className="row g-3 mb-3">
                          <div className="col-6 col-lg-3">
                            <div className="bg-light rounded-3 p-3 h-100">
                              <div className="small text-secondary">Longitud</div>
                              <div className="fw-bold fs-5">{formatearNumero(secuenciaMrna.longitud)} nt</div>
                            </div>
                          </div>
                          <div className="col-6 col-lg-3">
                            <div className="bg-light rounded-3 p-3 h-100">
                              <div className="small text-secondary">Contenido GC</div>
                              <div className="fw-bold fs-5">{estadisticasMrna.gc.toFixed(1)}%</div>
                            </div>
                          </div>
                          <div className="col-12 col-lg-6">
                            <div className="bg-light rounded-3 p-3 h-100">
                              <div className="small text-secondary mb-1">Composición</div>
                              <div className="d-flex gap-3 font-monospace small flex-wrap">
                                {['A', 'C', 'G', 'T'].map((b) => (
                                  <span key={b}>
                                    <strong>{b}</strong> {formatearNumero(estadisticasMrna.conteo[b])}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                          <div className="input-group input-group-sm" style={{ maxWidth: 320 }}>
                            <span className="input-group-text">
                              <i className="fas fa-search"></i>
                            </span>
                            <input
                              type="text"
                              className="form-control font-monospace"
                              placeholder="Buscar motivo (ej. ATG, TAA)"
                              aria-label="Buscar motivo en la secuencia de mRNA"
                              value={busquedaMrna}
                              onChange={(e) => setBusquedaMrna(e.target.value)}
                            />
                          </div>

                          <div className="d-flex flex-wrap gap-2 align-items-center">
                            {avisoMrna && <span className="small text-success">{avisoMrna}</span>}
                            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={copiarMrna}>
                              <i className="fas fa-copy me-1"></i>
                              Copiar FASTA
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() =>
                                descargarTexto(`${secuenciaMrna.accesion_solicitada}.fasta`, `${secuenciaMrna.fasta}\n`)
                              }
                            >
                              <i className="fas fa-file-download me-1"></i>
                              Descargar .fasta
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => enviarAlDetector(false)}
                              disabled={enviandoDetector}
                            >
                              {enviandoDetector ? (
                                <span className="spinner-border spinner-border-sm me-1"></span>
                              ) : (
                                <i className="fas fa-arrow-right me-1"></i>
                              )}
                              Usar en el detector
                            </button>
                          </div>
                        </div>

                        <VisorSecuencia secuencia={secuenciaMrna.secuencia} ancho={60} consulta={busquedaMrna} />

                        {secuenciaMrna.longitud > LIMITE_DETECTOR && (
                          <div className="alert alert-warning small mt-3 mb-0">
                            <strong>Atención:</strong> este transcrito tiene{' '}
                            {formatearNumero(secuenciaMrna.longitud)} nt y el detector acepta un máximo de{' '}
                            {formatearNumero(LIMITE_DETECTOR)}.
                            <div className="mt-2">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success"
                                onClick={() => enviarAlDetector(true)}
                                disabled={enviandoDetector}
                              >
                                Usar solo la CDS (± {MARGEN_CDS} nt)
                              </button>
                              <span className="ms-2 text-secondary">
                                Tu secuencia experimental debe cubrir esa misma región.
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="alert alert-info small mt-3 mb-0">
                          <strong>Importante:</strong> es el mRNA completo y puede incluir regiones UTR además
                          de la CDS. Al usarlo en el detector, los límites de la CDS se toman de la
                          anotación oficial de RefSeq.
                        </div>
                      </>
                    )}
                  </>
                )}
              </>
            )}

            {/* ---------------- PROTEÍNAS ---------------- */}
            {pestaña === 'proteinas' && (
              <>
                {cargandoSecuencias ? (
                  <Cargando texto="Recuperando secuencias FASTA desde NCBI..." />
                ) : errorSecuencias ? (
                  <div className="alert alert-warning small mb-0">
                    <strong>Error en NCBI RefSeq:</strong> {errorSecuencias}
                  </div>
                ) : !secuenciaSeleccionada ? (
                  <p className="text-secondary small mb-0">
                    No se encontraron secuencias proteicas RefSeq para este gen.
                  </p>
                ) : (
                  <>
                    {secuencias.length > 1 && (
                      <div className="mb-3" style={{ maxWidth: 520 }}>
                        <label htmlFor="sel-proteina" className="form-label small fw-semibold">
                          Proteína RefSeq
                        </label>
                        <select
                          id="sel-proteina"
                          className="form-select form-select-sm"
                          value={accesionSecuenciaActiva}
                          onChange={(e) => {
                            setAccesionSecuenciaActiva(e.target.value)
                            setBusquedaProteina('')
                            limpiarAvisoProteina()
                          }}
                        >
                          {secuencias.map((s) => (
                            <option key={s.accesion} value={s.accesion}>
                              {s.accesion} ({s.longitud} aa) — {s.descripcion}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 bg-light border rounded-3 p-3 mb-3">
                      <div className="small">
                        <strong className="font-monospace text-primary me-2">
                          {secuenciaSeleccionada.accesion}
                        </strong>
                        <span>{secuenciaSeleccionada.descripcion}</span>
                        <span className="badge bg-secondary ms-2">{secuenciaSeleccionada.longitud} aa</span>

                        {mapaRefseqAUniprot[secuenciaSeleccionada.accesion]?.length > 0 && (
                          <span className="ms-2 text-secondary">
                            → UniProt:
                            {mapaRefseqAUniprot[secuenciaSeleccionada.accesion].map((acc) => (
                              <button
                                key={acc}
                                type="button"
                                className="btn btn-link btn-sm p-0 ms-1 font-monospace text-decoration-none"
                                onClick={() => irAUniprot(acc)}
                              >
                                {acc}
                              </button>
                            ))}
                          </span>
                        )}
                      </div>

                      <div className="d-flex gap-2 align-items-center">
                        {avisoProteina && <span className="small text-success">{avisoProteina}</span>}
                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={copiarSecuencia}>
                          <i className="fas fa-copy me-1"></i>
                          Copiar
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() =>
                            descargarTexto(
                              `${secuenciaSeleccionada.accesion}.fasta`,
                              `>${secuenciaSeleccionada.accesion} ${secuenciaSeleccionada.descripcion || ''}\n${secuenciaSeleccionada.secuencia || ''}\n`
                            )
                          }
                        >
                          <i className="fas fa-download me-1"></i>
                          Descargar .fasta
                        </button>
                      </div>
                    </div>

                    {composicionProteina.length > 0 && (
                      <div className="mb-3">
                        <div className="small text-secondary mb-1">
                          Aminoácidos más frecuentes
                        </div>
                        <div className="d-flex flex-wrap gap-2 align-items-end">
                          {composicionProteina.map(({ aa, pct }) => (
                            <div key={aa} className="text-center" style={{ width: 52 }}>
                              <div
                                className="bg-primary rounded-top mx-auto"
                                style={{ height: Math.max(pct * 4, 3), width: 22, opacity: 0.8 }}
                                title={`${aa}: ${pct.toFixed(1)}%`}
                              ></div>
                              <div className="font-monospace small fw-bold">{aa}</div>
                              <div className="small text-secondary">{pct.toFixed(1)}%</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="input-group input-group-sm mb-2" style={{ maxWidth: 320 }}>
                      <span className="input-group-text">
                        <i className="fas fa-search"></i>
                      </span>
                      <input
                        type="text"
                        className="form-control font-monospace"
                        placeholder="Buscar motivo (ej. KDEL)"
                        aria-label="Buscar motivo en la secuencia proteica"
                        value={busquedaProteina}
                        onChange={(e) => setBusquedaProteina(e.target.value)}
                      />
                    </div>

                    <VisorSecuencia
                      secuencia={secuenciaSeleccionada.secuencia || ''}
                      ancho={50}
                      consulta={busquedaProteina}
                    />
                  </>
                )}
              </>
            )}

            {/* ---------------- UNIPROT ---------------- */}
            {pestaña === 'uniprot' && (
              <>
                {cargandoUniprot ? (
                  <Cargando texto="Consultando anotaciones en UniProtKB (puede tardar unos segundos)..." />
                ) : errorUniprot ? (
                  <div className="alert alert-warning small mb-0">
                    <strong>Error en UniProtKB:</strong> {errorUniprot}
                  </div>
                ) : (
                  <>
                    {erroresUniprot.length > 0 && (
                      <div className="alert alert-warning small">
                        No se pudieron recuperar {erroresUniprot.length} entrada(s) de UniProt (
                        {erroresUniprot.map((e) => e.accesion_uniprot).join(', ')}). Vuelve a
                        consultar el gen para reintentarlo.
                      </div>
                    )}

                    {anotaciones?.accesiones_sin_correspondencia?.length > 0 && (
                      <div className="alert alert-light border small">
                        {anotaciones.accesiones_sin_correspondencia.length} proteína(s) RefSeq no
                        tienen correspondencia en UniProtKB.
                      </div>
                    )}

                    {!proteinaSeleccionada ? (
                      <p className="text-secondary small mb-0">
                        No se encontraron anotaciones en UniProtKB para este gen.
                      </p>
                    ) : (
                      <>
                        {listaUniprot.length > 1 && (
                          <div className="mb-3" style={{ maxWidth: 520 }}>
                            <label htmlFor="sel-uniprot" className="form-label small fw-semibold">
                              Entrada UniProt ({totalRevisadas} Swiss-Prot · {totalTrembl} TrEMBL)
                            </label>
                            <select
                              id="sel-uniprot"
                              className="form-select form-select-sm"
                              value={accesionUniprotActiva}
                              onChange={(e) => setAccesionUniprotActiva(e.target.value)}
                            >
                              {listaUniprot.map((p) => (
                                <option key={p.accesion_uniprot} value={p.accesion_uniprot}>
                                  {p.accesion_uniprot} — {etiquetaRevision(p, true)} ({p.longitud} aa)
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <PanelAnotacionUniProt
                          key={proteinaSeleccionada.accesion_uniprot}
                          proteina={proteinaSeleccionada}
                        />

                        <div className="border rounded-3 p-3 mt-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
                          <div>
                            <h6 className="fw-bold mb-1">
                              <i className="fas fa-cubes me-2 text-primary"></i>
                              Estructuras 3D ({proteinaSeleccionada.accesion_uniprot})
                            </h6>
                            <p className="text-secondary small mb-0">
                              Modelo predicho o estructuras experimentales de esta proteína.
                            </p>
                          </div>

                          <div className="d-flex flex-wrap gap-2">
                            <a
                              href={`https://alphafold.ebi.ac.uk/entry/${proteinaSeleccionada.accesion_uniprot}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-sm btn-outline-primary"
                            >
                              <i className="fas fa-external-link-alt me-1"></i>
                              AlphaFold DB
                            </a>
                            <a
                              href={`https://www.rcsb.org/search?request=${encodeURIComponent(
                                JSON.stringify({
                                  query: {
                                    type: 'terminal',
                                    service: 'text',
                                    parameters: {
                                      attribute:
                                        'rcsb_polymer_entity_container_identifiers.reference_sequence_identifiers.database_accession',
                                      operator: 'exact_match',
                                      value: proteinaSeleccionada.accesion_uniprot,
                                    },
                                  },
                                  return_type: 'entry',
                                })
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-sm btn-outline-secondary"
                            >
                              <i className="fas fa-external-link-alt me-1"></i>
                              RCSB PDB
                            </a>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}
              </>
            )}

            {/* PIE */}
            <footer className="border-top pt-3 mt-4 text-secondary small">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>
                  <strong>Fuentes:</strong>{' '}
                  <a
                    href={`https://www.ncbi.nlm.nih.gov/gene/${genSeleccionado.gene_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-decoration-none"
                  >
                    NCBI Gene ({genSeleccionado.gene_id})
                  </a>

                  {proteinaSeleccionada?.accesion_uniprot && (
                    <>
                      {' · '}
                      <a
                        href={`https://www.uniprot.org/uniprotkb/${proteinaSeleccionada.accesion_uniprot}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-decoration-none"
                      >
                        UniProtKB ({proteinaSeleccionada.accesion_uniprot})
                      </a>
                    </>
                  )}

                  {' · '}RCSB PDB y AlphaFold DB
                </div>

                <span className="text-muted">
                  BioGenAnalyzer · Uso académico y de investigación
                </span>
              </div>

              <div className="mt-2">
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none"
                  onClick={() => setMostrarAvisos(!mostrarAvisos)}
                  aria-expanded={mostrarAvisos}
                >
                  <i className="fas fa-info-circle me-1"></i>
                  {mostrarAvisos
                    ? 'Ocultar fuentes y avisos legales'
                    : 'Fuentes, atribuciones y avisos legales'}
                  <i className={`fas ${mostrarAvisos ? 'fa-chevron-up' : 'fa-chevron-down'} ms-2`}></i>
                </button>
              </div>

              {mostrarAvisos && (
                <div className="bg-light border rounded-3 p-3 mt-3">
                  <h6 className="fw-bold">NCBI</h6>
                  <p>
                    BioGenAnalyzer utiliza servicios y datos públicos de NCBI,
                    incluidos recursos de RefSeq y Gene. Es un proyecto académico
                    independiente y no está afiliado, patrocinado ni respaldado
                    por NCBI o los National Institutes of Health (NIH).
                  </p>
                  <p>
                    El uso de estos recursos está sujeto a las políticas y
                    condiciones de NCBI.
                    {' '}
                    <a
                      href="https://www.ncbi.nlm.nih.gov/home/about/policies/"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Consultar políticas oficiales de NCBI
                    </a>
                  </p>

                  <hr />

                  <h6 className="fw-bold">UniProt</h6>
                  <p>
                    Las anotaciones y los datos de proteínas se consultan desde
                    UniProt. Los datos sujetos a derechos de autor se atribuyen
                    conforme a las condiciones de uso y licencia aplicables.
                  </p>
                  <a
                    href="https://www.uniprot.org/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    UniProt
                  </a>
                  {' · '}
                  <a
                    href="https://creativecommons.org/licenses/by/4.0/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Licencia CC BY 4.0
                  </a>

                  <hr />

                  <h6 className="fw-bold">Aviso de uso médico</h6>
                  <p className="mb-0">
                    La información proporcionada tiene fines académicos e
                    informativos. Los resultados no constituyen un diagnóstico
                    médico ni una recomendación de tratamiento. Consulte a un
                    profesional de la salud para interpretar información genética
                    o médica.
                  </p>
                </div>
              )}
            </footer>

          </div>
        </div>
      )}
    </div>
  )
}