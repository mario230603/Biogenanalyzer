import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Form, InputGroup, Offcanvas } from 'react-bootstrap'
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
} from 'react-router-dom'

// ==========================================================
// MÓDULOS DE LA PLATAFORMA (única fuente para menú y buscador)
// ==========================================================

const MODULOS = [
  {
    ruta: '/menu',
    texto: 'Menú principal',
    icono: 'fa-bars',
    claves: 'inicio home principal modulos',
  },
  {
    ruta: '/analisis',
    texto: 'Análisis de Variantes',
    icono: 'fa-dna',
    claves: 'variantes mutaciones adn secuencias alineamiento cds proteina snp',
  },
  {
    ruta: '/riesgo',
    texto: 'Predicción de riesgo',
    icono: 'fa-heart-pulse',
    claves: 'diabetes riesgo prediccion machine learning salud',
  },
  {
    ruta: '/ncbi',
    texto: 'Análisis Génico',
    icono: 'fa-database',
    claves: 'ncbi uniprot genes gen proteinas mrna genomico refseq',
  },
]

const normalizar = (texto) =>
  String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

const iniciales = (usuario) =>
  `${usuario?.nombre?.[0] ?? ''}${usuario?.apellido?.[0] ?? ''}`.toUpperCase() ||
  '?'

// ==========================================================
// ESTILOS (hover y foco no se pueden hacer con estilos en línea)
// ==========================================================

const ESTILOS = `
  .nav-modulo {
    display: flex;
    align-items: center;
    padding: 12px 16px;
    margin-bottom: 6px;
    border-radius: 8px;
    color: rgba(255, 255, 255, 0.85);
    text-decoration: none;
    transition: background-color 0.2s ease, color 0.2s ease;
  }
  .nav-modulo:hover { background-color: rgba(255, 255, 255, 0.1); color: #fff; }
  .nav-modulo.active { background-color: #2563eb; color: #fff; font-weight: 600; }
  .nav-modulo:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
  .salto-contenido {
    position: absolute; left: -9999px; top: 0; z-index: 2000;
    background: #fff; color: #0b1b4d; padding: 8px 14px; border-radius: 0 0 8px 0;
  }
  .salto-contenido:focus { left: 0; }
  .sugerencia-busqueda:hover, .sugerencia-busqueda.activa { background-color: #eef2ff; }
`

// ==========================================================
// NAVEGACIÓN LATERAL (se reutiliza en escritorio y móvil)
// ==========================================================

function Navegacion({ onNavegar }) {
  return (
    <nav className="d-flex flex-column" aria-label="Navegación principal">
      {MODULOS.map((modulo) => (
        <NavLink
          key={modulo.ruta}
          to={modulo.ruta}
          onClick={onNavegar}
          className="nav-modulo"
        >
          <i
            className={`fas ${modulo.icono} me-2`}
            style={{ width: '20px' }}
            aria-hidden="true"
          ></i>
          {modulo.texto}
        </NavLink>
      ))}
    </nav>
  )
}

// ==========================================================
// LAYOUT
// ==========================================================

export default function Layout() {
  const navigate = useNavigate()
  const location = useLocation()

  // Datos del usuario enviados por ProtectedRoute.
  const usuario = useOutletContext()

  const [menuAbierto, setMenuAbierto] = useState(false)
  const [consulta, setConsulta] = useState('')
  const [sugerenciasVisibles, setSugerenciasVisibles] = useState(false)
  const [indiceActivo, setIndiceActivo] = useState(0)

  const campoBusqueda = useRef(null)
  const contenidoRef = useRef(null)

  // Cerrar sesión: elimina el token y redirige al login sin dejar historial.
  const handleLogout = () => {
    sessionStorage.removeItem('access_token')
    navigate('/login', { replace: true })
  }

  // Módulos que coinciden con lo escrito en el buscador.
  const coincidencias = useMemo(() => {
    const q = normalizar(consulta).trim()
    if (!q) return []
    return MODULOS.filter((m) =>
      normalizar(`${m.texto} ${m.claves}`).includes(q)
    )
  }, [consulta])

  const irAModulo = (ruta) => {
    navigate(ruta)
    setConsulta('')
    setSugerenciasVisibles(false)
    campoBusqueda.current?.blur()
  }

  const enviarBusqueda = (evento) => {
    evento.preventDefault()
    const elegido = coincidencias[indiceActivo] ?? coincidencias[0]
    if (elegido) irAModulo(elegido.ruta)
  }

  const manejarTeclas = (evento) => {
    if (evento.key === 'ArrowDown' && coincidencias.length > 0) {
      evento.preventDefault()
      setIndiceActivo((i) => (i + 1) % coincidencias.length)
    } else if (evento.key === 'ArrowUp' && coincidencias.length > 0) {
      evento.preventDefault()
      setIndiceActivo((i) => (i - 1 + coincidencias.length) % coincidencias.length)
    } else if (evento.key === 'Escape') {
      setConsulta('')
      setSugerenciasVisibles(false)
      campoBusqueda.current?.blur()
    }
  }

  // Atajo: «/» enfoca el buscador (si no se está escribiendo en otro campo).
  useEffect(() => {
    const alPulsar = (evento) => {
      const destino = evento.target
      const escribiendo =
        destino instanceof HTMLElement &&
        (destino.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(destino.tagName))

      if (evento.key === '/' && !escribiendo) {
        evento.preventDefault()
        campoBusqueda.current?.focus()
      }
    }

    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [])

  // Al cambiar de página: cerrar el menú móvil y volver arriba.
  useEffect(() => {
    setMenuAbierto(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  const nombreCompleto =
    [usuario?.nombre, usuario?.apellido].filter(Boolean).join(' ') || 'Usuario'

  return (
    <div className="min-vh-100 d-flex flex-column">
      <style>{ESTILOS}</style>

      <a href="#contenido-principal" className="salto-contenido">
        Saltar al contenido
      </a>

      {/* ENCABEZADO */}
      <header
        className="d-flex justify-content-between align-items-center
                   flex-wrap gap-3 p-3 text-white shadow-sm"
        style={{
          backgroundColor: '#0b0f2f',
          position: 'sticky',
          top: 0,
          zIndex: 1030,
        }}
      >
        <div className="d-flex align-items-center gap-2">
          {/* Botón de menú: solo en pantallas pequeñas */}
          <Button
            type="button"
            variant="outline-light"
            size="sm"
            className="d-md-none"
            onClick={() => setMenuAbierto(true)}
            aria-label="Abrir menú de navegación"
          >
            <i className="fas fa-bars" aria-hidden="true"></i>
          </Button>

          <h2 className="m-0 fw-bold fs-4">
            <i className="fas fa-dna me-2" aria-hidden="true"></i>
            BioGenAnalyzer
          </h2>
        </div>

        {/* Buscador de módulos */}
        <Form
          className="d-none d-md-block position-relative"
          style={{ width: '320px' }}
          onSubmit={enviarBusqueda}
          role="search"
        >
          <InputGroup>
            <Form.Control
              ref={campoBusqueda}
              type="search"
              placeholder="Buscar módulo…  ( / )"
              aria-label="Buscar módulo"
              value={consulta}
              autoComplete="off"
              onChange={(e) => {
                setConsulta(e.target.value)
                setIndiceActivo(0)
                setSugerenciasVisibles(true)
              }}
              onFocus={() => setSugerenciasVisibles(true)}
              onBlur={() => setSugerenciasVisibles(false)}
              onKeyDown={manejarTeclas}
              style={{ borderRadius: '20px 0 0 20px' }}
            />

            <Button
              type="submit"
              variant="light"
              aria-label="Ir al módulo buscado"
              style={{ borderRadius: '0 20px 20px 0' }}
            >
              <i className="fas fa-search" aria-hidden="true"></i>
            </Button>
          </InputGroup>

          {sugerenciasVisibles && consulta.trim() && (
            <div
              className="position-absolute w-100 bg-white text-dark rounded shadow mt-1 overflow-hidden"
              style={{ zIndex: 1040 }}
              role="listbox"
            >
              {coincidencias.length > 0 ? (
                coincidencias.map((modulo, i) => (
                  <button
                    key={modulo.ruta}
                    type="button"
                    role="option"
                    aria-selected={i === indiceActivo}
                    className={`sugerencia-busqueda d-block w-100 text-start border-0 bg-transparent px-3 py-2 ${
                      i === indiceActivo ? 'activa' : ''
                    }`}
                    // mouseDown evita que el campo pierda el foco antes del clic
                    onMouseDown={(e) => {
                      e.preventDefault()
                      irAModulo(modulo.ruta)
                    }}
                  >
                    <i
                      className={`fas ${modulo.icono} me-2 text-primary`}
                      style={{ width: '20px' }}
                      aria-hidden="true"
                    ></i>
                    {modulo.texto}
                  </button>
                ))
              ) : (
                <div className="px-3 py-2 small text-secondary">
                  Ningún módulo coincide con «{consulta}».
                </div>
              )}
            </div>
          )}
        </Form>

        {/* Usuario y cierre de sesión */}
        <div className="d-flex align-items-center gap-3">
          <div className="d-flex align-items-center gap-2">
            <span
              className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
              style={{
                width: 36,
                height: 36,
                backgroundColor: '#2563eb',
                fontSize: '0.85rem',
              }}
              aria-hidden="true"
            >
              {iniciales(usuario)}
            </span>
            <span className="fw-bold d-none d-sm-inline">{nombreCompleto}</span>
          </div>

          <Button
            type="button"
            variant="primary"
            onClick={handleLogout}
            className="fw-bold px-3"
          >
            <i className="fas fa-right-from-bracket me-2" aria-hidden="true"></i>
            <span className="d-none d-sm-inline">Cerrar sesión</span>
            <span className="d-sm-none">Salir</span>
          </Button>
        </div>
      </header>

      {/* MENÚ LATERAL EN MÓVIL */}
      <Offcanvas
        show={menuAbierto}
        onHide={() => setMenuAbierto(false)}
        placement="start"
        className="text-white"
        style={{ backgroundColor: '#0b1b4d', width: '270px' }}
      >
        <Offcanvas.Header closeButton closeVariant="white">
          <Offcanvas.Title className="fw-bold">BioGenAnalyzer</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          <Navegacion onNavegar={() => setMenuAbierto(false)} />
        </Offcanvas.Body>
      </Offcanvas>

      {/* CUERPO: BARRA LATERAL Y CONTENIDO */}
      <div className="d-flex flex-grow-1">
        {/* BARRA LATERAL (escritorio) */}
        <aside
          className="text-white p-3 d-none d-md-flex flex-column flex-shrink-0"
          style={{ width: '250px', backgroundColor: '#0b1b4d' }}
        >
          <h6 className="text-uppercase text-white-50 mb-3 px-3">Navegación</h6>

          <Navegacion />

          <div className="mt-auto pt-4 px-3 small text-white-50">
            Uso académico y de investigación. No sustituye el criterio
            clínico.
          </div>
        </aside>

        {/* CONTENIDO PRINCIPAL DINÁMICO */}
        <main
          id="contenido-principal"
          ref={contenidoRef}
          tabIndex={-1}
          className="flex-grow-1 p-3 p-md-4"
          style={{ minWidth: 0, backgroundColor: '#f4f6f9', outline: 'none' }}
        >
          {/* Se pasan los datos del usuario a Menu, Analisis, etc. */}
          <Outlet context={usuario} />
        </main>
      </div>
    </div>
  )
}