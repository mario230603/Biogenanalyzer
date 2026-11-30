
import { useState } from 'react'
import {
  Container,
  Card,
  Form,
  Button,
  Alert,
  Spinner,
  Table,
  Row,
  Col,
  Badge,
  Accordion,
  ProgressBar,
} from 'react-bootstrap'
import { analizarVariantes } from '../services/api'

// ==========================================================
// TABLA DEL CÓDIGO GENÉTICO: AMINOÁCIDOS
// ==========================================================

const AMINOACIDOS = [
  { nombre: 'Alanina', tres: 'Ala', uno: 'A' },
  { nombre: 'Arginina', tres: 'Arg', uno: 'R' },
  { nombre: 'Asparagina', tres: 'Asn', uno: 'N' },
  { nombre: 'Ácido aspártico', tres: 'Asp', uno: 'D' },
  { nombre: 'Cisteína', tres: 'Cys', uno: 'C' },
  { nombre: 'Glutamina', tres: 'Gln', uno: 'Q' },
  { nombre: 'Ácido glutámico', tres: 'Glu', uno: 'E' },
  { nombre: 'Glicina', tres: 'Gly', uno: 'G' },
  { nombre: 'Histidina', tres: 'His', uno: 'H' },
  { nombre: 'Isoleucina', tres: 'Ile', uno: 'I' },
  { nombre: 'Leucina', tres: 'Leu', uno: 'L' },
  { nombre: 'Lisina', tres: 'Lys', uno: 'K' },
  { nombre: 'Metionina', tres: 'Met', uno: 'M' },
  { nombre: 'Fenilalanina', tres: 'Phe', uno: 'F' },
  { nombre: 'Prolina', tres: 'Pro', uno: 'P' },
  { nombre: 'Serina', tres: 'Ser', uno: 'S' },
  { nombre: 'Treonina', tres: 'Thr', uno: 'T' },
  { nombre: 'Triptófano', tres: 'Trp', uno: 'W' },
  { nombre: 'Tirosina', tres: 'Tyr', uno: 'Y' },
  { nombre: 'Valina', tres: 'Val', uno: 'V' },
]

const STOP = {
  nombre: 'Codón de terminación',
  tres: 'STOP',
  uno: '*',
}

// ==========================================================
// FUNCIONES AUXILIARES
// ==========================================================

function contarNucleotidos(secuencia) {
  if (!secuencia) return 0

  return secuencia
    .split(/\r?\n/)
    .filter((linea) => !linea.trim().startsWith('>'))
    .join('')
    .replace(/\s/g, '')
    .length
}

function normalizarLista(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return []
  }

  return (Array.isArray(valor) ? valor : [valor])
    .filter((item) => item !== null && item !== undefined && String(item).trim())
    .map(String)
}

function formatearNombre(valor) {
  return String(valor || '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (letra) => letra.toUpperCase())
}

function normalizarClave(valor) {
  return String(valor || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_')
}

function obtenerEtiquetaConsecuencia(tipo) {
  const clave = normalizarClave(tipo)

  const etiquetas = {
    sinonima: 'Mutación sinónima',
    missense_conservadora: 'Missense conservadora',
    missense_radical: 'Missense radical',
    nonsense: 'Nonsense',
    frameshift: 'Frameshift',
    afectado_por_frameshift: 'Codones afectados por frameshift',
    stop_gain: 'Ganancia de STOP',
    ganancia_stop: 'Ganancia de STOP',
    ganancia_de_stop: 'Ganancia de STOP',
    stop_loss: 'Pérdida de STOP',
    perdida_stop: 'Pérdida de STOP',
    perdida_de_stop: 'Pérdida de STOP',
    restauracion_marco: 'Restauración del marco',
  }

  return etiquetas[clave] || formatearNombre(tipo || 'Sin clasificar')
}

function obtenerColorConsecuencia(tipo) {
  const clave = normalizarClave(tipo)

  if (clave === 'sinonima') return 'success'
  if (clave === 'missense_conservadora') return 'info'
  if (clave === 'missense_radical') return 'warning'

  if (
    [
      'nonsense',
      'frameshift',
      'stop_gain',
      'ganancia_stop',
      'ganancia_de_stop',
      'stop_loss',
      'perdida_stop',
      'perdida_de_stop',
    ].includes(clave)
  ) {
    return 'danger'
  }

  if (clave === 'restauracion_marco') return 'primary'

  return 'secondary'
}

function obtenerColorVariante(tipo) {
  const clave = normalizarClave(tipo)

  if (clave === 'sustitucion') return 'warning'
  if (clave === 'insercion') return 'success'
  if (clave === 'delecion') return 'danger'

  return 'secondary'
}

function obtenerNombreVariante(tipo) {
  const clave = normalizarClave(tipo)

  const nombres = {
    sustitucion: 'Sustitución',
    insercion: 'Inserción',
    delecion: 'Deleción',
  }

  return nombres[clave] || formatearNombre(tipo)
}

function obtenerAminoacido(codigo) {
  const letra = String(codigo || '').toUpperCase()

  if (letra === '*') return STOP

  return AMINOACIDOS.find((aa) => aa.uno === letra) || {
    nombre: 'Aminoácido no identificado',
    tres: '—',
    uno: letra || '—',
  }
}

function obtenerPosicionCodon(diferencia) {
  const posicion =
    diferencia?.posicion_codon ??
    diferencia?.posicion_codon_referencia ??
    diferencia?.posicion_codon_muestra

  const numero = Number(posicion)

  return Number.isInteger(numero) && numero > 0 ? numero : null
}

function obtenerDiferenciasDeSecuencia(referencia, muestra) {
  const ref = String(referencia || '')
  const alt = String(muestra || '')

  const posiciones = new Set()
  const longitudComun = Math.min(ref.length, alt.length)

  for (let i = 0; i < longitudComun; i += 1) {
    if (ref[i] !== alt[i]) {
      posiciones.add(i)
    }
  }

  // Si las longitudes son distintas, se resaltan también
  // los residuos adicionales de la secuencia más larga.
  if (ref.length !== alt.length) {
    for (let i = longitudComun; i < Math.max(ref.length, alt.length); i += 1) {
      posiciones.add(i)
    }
  }

  return posiciones
}

// ==========================================================
// SECUENCIA PROTEICA CON RESALTADO
// ==========================================================

function SecuenciaProteica({
  titulo,
  secuencia,
  posiciones,
  color,
}) {
  if (!secuencia) {
    return (
      <div className="border rounded-3 p-3 h-100">
        <strong>{titulo}</strong>
        <p className="text-secondary mb-0 mt-2">
          Secuencia no disponible.
        </p>
      </div>
    )
  }

  return (
    <div className="border rounded-3 p-3 h-100">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <strong>{titulo}</strong>
        <Badge bg="secondary">{secuencia.length} aa</Badge>
      </div>

      <div
        className="bg-light rounded-3 p-3"
        style={{
          fontFamily: 'monospace',
          fontSize: '0.95rem',
          lineHeight: 2.1,
          overflowWrap: 'anywhere',
          wordBreak: 'break-word',
        }}
      >
        {Array.from(secuencia).map((aminoacido, indice) => {
          const resaltado = posiciones.has(indice)

          return (
            <span
              key={indice}
              title={`Posición ${indice + 1}: ${obtenerAminoacido(aminoacido).nombre}`}
              style={{
                display: 'inline-block',
                minWidth: '1.15em',
                textAlign: 'center',
                marginRight: '1px',
                borderRadius: '4px',
                fontWeight: resaltado ? 800 : 500,
                backgroundColor: resaltado ? color : 'transparent',
                color: resaltado ? '#ffffff' : '#263238',
                outline: resaltado ? '1px solid rgba(0,0,0,0.12)' : 'none',
              }}
            >
              {aminoacido}
            </span>
          )
        })}
      </div>

      <div className="small text-secondary mt-2">
        Pasa el cursor sobre un aminoácido para consultar su posición y nombre.
      </div>
    </div>
  )
}

// ==========================================================
// DETALLE FISICOQUÍMICO
// ==========================================================

function DetalleAminoacido({ titulo, detalle }) {
  if (!detalle || typeof detalle !== 'object') return null

  return (
    <div className="border rounded-3 p-3 h-100">
      <strong className="d-block mb-3">{titulo}</strong>

      <div className="d-flex align-items-center gap-3 mb-3">
        <div
          className="rounded-3 bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center fw-bold"
          style={{
            width: 48,
            height: 48,
            fontSize: 23,
            flexShrink: 0,
          }}
        >
          {detalle.codigo || '—'}
        </div>

        <div>
          <div className="fw-semibold">
            {detalle.nombre || 'No especificado'}
          </div>
          <small className="text-secondary">
            {detalle.codigo_tres_letras || '—'}
          </small>
        </div>
      </div>

      <div className="small d-flex flex-column gap-2">
        <div>
          <strong>Polaridad:</strong> {detalle.polaridad || '—'}
        </div>
        <div>
          <strong>Carga:</strong> {detalle.carga || '—'}
        </div>
        <div>
          <strong>Hidrofobicidad:</strong> {detalle.hidrofobicidad || '—'}
        </div>
        <div>
          <strong>Grupo químico:</strong> {detalle.grupo_quimico || '—'}
        </div>
      </div>
    </div>
  )
}

// ==========================================================
// TABLA DE AMINOÁCIDOS
// ==========================================================

function TablaAminoacidos() {
  return (
    <Accordion className="mt-3">
      <Accordion.Item eventKey="aminoacidos">
        <Accordion.Header>
          Consultar tabla de códigos de aminoácidos
        </Accordion.Header>

        <Accordion.Body>
          <p className="small text-secondary">
            La secuencia proteica utiliza códigos de una letra.
            Consulta aquí su equivalencia con el nombre completo.
          </p>

          <div className="table-responsive">
            <Table bordered hover size="sm" className="align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Aminoácido</th>
                  <th>Código de tres letras</th>
                  <th>Código de una letra</th>
                </tr>
              </thead>

              <tbody>
                {AMINOACIDOS.map((aa) => (
                  <tr key={aa.uno}>
                    <td>{aa.nombre}</td>
                    <td>
                      <code>{aa.tres}</code>
                    </td>
                    <td>
                      <Badge bg="primary">{aa.uno}</Badge>
                    </td>
                  </tr>
                ))}

                <tr>
                  <td>Codón de terminación</td>
                  <td>
                    <code>STOP</code>
                  </td>
                  <td>
                    <Badge bg="dark">*</Badge>
                  </td>
                </tr>
              </tbody>
            </Table>
          </div>
        </Accordion.Body>
      </Accordion.Item>
    </Accordion>
  )
}

// ==========================================================
// INFORMACIÓN TÉCNICA RECURSIVA
// ==========================================================

function MostrarDatos({ datos, nivel = 0 }) {
  if (datos === null || datos === undefined) {
    return <span className="text-secondary">No disponible</span>
  }

  if (typeof datos === 'boolean') {
    return (
      <Badge bg={datos ? 'success' : 'secondary'}>
        {datos ? 'Sí' : 'No'}
      </Badge>
    )
  }

  if (typeof datos !== 'object') {
    return <span className="text-break">{String(datos)}</span>
  }

  if (Array.isArray(datos)) {
    if (datos.length === 0) {
      return <span className="text-secondary">Sin registros</span>
    }

    return (
      <div className="d-flex flex-column gap-2">
        {datos.map((elemento, indice) => (
          <div key={indice} className="border rounded p-2">
            <MostrarDatos datos={elemento} nivel={nivel + 1} />
          </div>
        ))}
      </div>
    )
  }

  const entradas = Object.entries(datos).filter(
    ([, valor]) => valor !== null && valor !== undefined
  )

  return (
    <div className="d-flex flex-column gap-2">
      {entradas.map(([clave, valor]) => (
        <div key={clave} className="border-bottom pb-2">
          <div className="small fw-semibold text-secondary mb-1">
            {formatearNombre(clave)}
          </div>
          <div className={nivel < 2 ? 'ps-2' : ''}>
            <MostrarDatos datos={valor} nivel={nivel + 1} />
          </div>
        </div>
      ))}
    </div>
  )
}

// ==========================================================
// COMPONENTE PRINCIPAL
// ==========================================================

export default function Analisis() {
  const [secuenciaReferencia, setSecuenciaReferencia] = useState('')
  const [secuenciaMuestra, setSecuenciaMuestra] = useState('')

  const [tipoAnalisis, setTipoAnalisis] = useState('avanzado')
  const [metodoCds, setMetodoCds] = useState('primer_atg')
  const [marcoLectura, setMarcoLectura] = useState('1')
  const [inicioCds, setInicioCds] = useState('1')
  const [finCds, setFinCds] = useState('')

  const [resultado, setResultado] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')

  const longitudReferencia = contarNucleotidos(secuenciaReferencia)
  const longitudMuestra = contarNucleotidos(secuenciaMuestra)

  // --------------------------------------------------------
  // EJECUTAR ANÁLISIS
  // --------------------------------------------------------

  const ejecutarAnalisis = async (event) => {
    event.preventDefault()

    setError('')
    setResultado(null)

    if (!secuenciaReferencia.trim() || !secuenciaMuestra.trim()) {
      setError('Debes ingresar las dos secuencias para continuar.')
      return
    }

    const opciones = {
      tipo_analisis: tipoAnalisis,
    }

    if (tipoAnalisis === 'avanzado') {
      opciones.metodo_cds = metodoCds

      if (metodoCds === 'manual') {
        const inicio = Number(inicioCds)
        const fin = Number(finCds)
        const marco = Number(marcoLectura)

        if (
          !Number.isInteger(inicio) ||
          !Number.isInteger(fin) ||
          inicio < 1 ||
          fin < inicio ||
          !Number.isInteger(marco) ||
          marco < 1 ||
          marco > 3
        ) {
          setError('Las coordenadas del CDS o el marco de lectura no son válidos.')
          return
        }

        if (fin > longitudReferencia) {
          setError('La coordenada final del CDS supera la longitud de la secuencia de referencia.')
          return
        }

        opciones.inicio_cds = inicio
        opciones.fin_cds = fin
        opciones.marco_lectura = marco
      }
    }

    setCargando(true)

    try {
      const datos = await analizarVariantes(
        secuenciaReferencia,
        secuenciaMuestra,
        opciones
      )

      if (!datos || typeof datos !== 'object') {
        throw new Error('El servidor no devolvió un resultado válido.')
      }

      setResultado(datos)
    } catch (err) {
      setError(err.message || 'Ocurrió un error al analizar las secuencias.')
    } finally {
      setCargando(false)
    }
  }

  // --------------------------------------------------------
  // LIMPIAR FORMULARIO
  // --------------------------------------------------------

  const limpiarFormulario = () => {
    setSecuenciaReferencia('')
    setSecuenciaMuestra('')
    setResultado(null)
    setError('')
    setInicioCds('1')
    setFinCds('')
    setMarcoLectura('1')
  }

  // --------------------------------------------------------
  // DATOS DEL RESULTADO
  // --------------------------------------------------------

  const variantes = Array.isArray(resultado?.variantes)
    ? resultado.variantes
    : []

  const resumen =
    resultado?.resumen && typeof resultado.resumen === 'object'
      ? resultado.resumen
      : {}

  const alineamiento = resultado?.alineamiento || {}
  const avanzado = resultado?.analisis_avanzado || null
  const analisisMarco = resultado?.analisis_marco_lectura || null

  const proteinas = avanzado?.proteinas || {}

  const diferenciasProteicas = Array.isArray(avanzado?.diferencias)
    ? avanzado.diferencias
    : []

  const resumenConsecuencias =
    avanzado?.resumen_consecuencias &&
    typeof avanzado.resumen_consecuencias === 'object' &&
    !Array.isArray(avanzado.resumen_consecuencias)
      ? avanzado.resumen_consecuencias
      : {}

  const coordenadasCds = avanzado?.coordenadas_cds_referencia || {}

  const proteinaReferencia = String(proteinas.proteina_referencia || '')
  const proteinaMuestra = String(proteinas.proteina_muestra || '')

  const haySecuenciasProteicas =
    Boolean(proteinaReferencia) && Boolean(proteinaMuestra)

  let hayCambioProteico = null

  if (typeof proteinas.hay_cambio_en_secuencia_proteica === 'boolean') {
    hayCambioProteico = proteinas.hay_cambio_en_secuencia_proteica
  } else if (typeof avanzado?.hay_cambio_en_secuencia_proteica === 'boolean') {
    hayCambioProteico = avanzado.hay_cambio_en_secuencia_proteica
  } else if (haySecuenciasProteicas) {
    hayCambioProteico = proteinaReferencia !== proteinaMuestra
  }

  // --------------------------------------------------------
  // POSICIONES DE AMINOÁCIDOS QUE SE DEBEN RESALTAR
  // --------------------------------------------------------

  const posicionesReferencia = new Set()
  const posicionesMuestra = new Set()

  diferenciasProteicas.forEach((diferencia) => {
    const posicion = obtenerPosicionCodon(diferencia)

    if (posicion) {
      posicionesReferencia.add(posicion - 1)
      posicionesMuestra.add(posicion - 1)
    }
  })

  // Si el backend no devuelve registros individuales,
  // se comparan directamente las secuencias de aminoácidos.
  // Esto resalta diferencias observadas, no identifica por sí
  // solo la posición causal de una variante.

  if (
    posicionesReferencia.size === 0 &&
    haySecuenciasProteicas &&
    proteinaReferencia !== proteinaMuestra
  ) {
    const posiciones = obtenerDiferenciasDeSecuencia(
      proteinaReferencia,
      proteinaMuestra
    )

    posiciones.forEach((posicion) => {
      posicionesReferencia.add(posicion)
      posicionesMuestra.add(posicion)
    })
  }

  // --------------------------------------------------------
  // ADVERTENCIAS UNIFICADAS
  // --------------------------------------------------------

  const advertencias = [
    ...normalizarLista(resultado?.advertencias),
    ...normalizarLista(avanzado?.advertencias),
    ...normalizarLista(resultado?.advertencia),
  ]

  const advertenciasUnicas = [...new Set(advertencias)]

  // --------------------------------------------------------
  // IDENTIDAD
  // --------------------------------------------------------

  const identidad = Number(resultado?.identidad_porcentual ?? 0)
  const identidadVisual = Math.min(100, Math.max(0, identidad))

  // --------------------------------------------------------
  // RESUMEN DE CONSECUENCIAS
  // --------------------------------------------------------

  const consecuenciasVisibles = Object.entries(resumenConsecuencias)
    .filter(([tipo, cantidad]) => {
      const clave = normalizarClave(tipo)

      return (
        Number(cantidad) > 0 &&
        clave !== 'afectado_por_frameshift' &&
        clave !== 'codones_afectados_por_frameshift'
      )
    })

  const eventosFrameshift = Number(
    resumenConsecuencias.frameshift ??
    resumenConsecuencias.eventos_frameshift ??
    0
  )

  const codonesAfectadosFrameshift = Number(
    resumenConsecuencias.afectado_por_frameshift ??
    resumenConsecuencias.codones_afectados_por_frameshift ??
    0
  )

  // --------------------------------------------------------
  // INTERFAZ
  // --------------------------------------------------------

  return (
    <Container fluid className="py-3 px-lg-4">

      {/* ENCABEZADO */}

      <div className="mb-4">
        <div className="d-flex align-items-center gap-3 mb-2">
          <div
            className="rounded-3 d-flex align-items-center justify-content-center"
            style={{
              width: 52,
              height: 52,
              backgroundColor: '#eaf2ff',
              color: '#174ea6',
              fontSize: 25,
            }}
          >
            <i className="fas fa-dna"></i>
          </div>

          <div>
            <h2 className="fw-bold mb-1" style={{ color: '#0b1b4d' }}>
              Detector de Variantes Genéticas
            </h2>

            <p className="text-secondary mb-0">
              Comparación de secuencias y análisis de consecuencias moleculares.
            </p>
          </div>
        </div>
      </div>

      {/* EXPLICACIÓN */}

      <Alert variant="info" className="border-0 shadow-sm mb-4">
        <div className="d-flex gap-3">
          <i className="fas fa-info-circle fs-4 mt-1"></i>

          <div>
            <strong>¿Cómo utilizar este módulo?</strong>

            <p className="mb-1 mt-1">
              Introduce una secuencia de referencia y una secuencia experimental.
              Puedes pegar directamente el formato FASTA de NCBI.
            </p>

            <small>
              Este módulo compara las secuencias que ingreses. No realiza
              búsquedas externas en NCBI.
            </small>
          </div>
        </div>
      </Alert>

      {/* FORMULARIO */}

      <Card className="border-0 shadow-sm mb-4">
        <Card.Body className="p-3 p-lg-4">

          <div className="d-flex justify-content-between flex-wrap gap-2 mb-3">
            <div>
              <h5 className="fw-bold mb-1">1. Secuencias de entrada</h5>
              <small className="text-secondary">
                Introduce las secuencias que deseas comparar.
              </small>
            </div>

            <Badge bg="light" text="dark" className="border">
              FASTA o secuencia directa
            </Badge>
          </div>

          <Form onSubmit={ejecutarAnalisis}>
            <Row className="g-3">

              <Col lg={6}>
                <Form.Group>
                  <Form.Label className="fw-semibold">
                    <i className="fas fa-database text-primary me-2"></i>
                    Secuencia de referencia
                  </Form.Label>

                  <Form.Control
                    as="textarea"
                    rows={9}
                    value={secuenciaReferencia}
                    onChange={(e) => setSecuenciaReferencia(e.target.value)}
                    placeholder={'>NM_000000.0\nATGGAACTGTAA...'}
                    required
                    spellCheck={false}
                    style={{
                      fontFamily: 'monospace',
                      fontSize: '0.88rem',
                      resize: 'vertical',
                    }}
                  />

                  <div className="d-flex justify-content-between mt-2">
                    <small className="text-secondary">
                      Secuencia de referencia o tipo silvestre.
                    </small>
                    <small className="fw-semibold">{longitudReferencia} nt</small>
                  </div>
                </Form.Group>
              </Col>

              <Col lg={6}>
                <Form.Group>
                  <Form.Label className="fw-semibold">
                    <i className="fas fa-flask text-success me-2"></i>
                    Secuencia experimental
                  </Form.Label>

                  <Form.Control
                    as="textarea"
                    rows={9}
                    value={secuenciaMuestra}
                    onChange={(e) => setSecuenciaMuestra(e.target.value)}
                    placeholder={'>Muestra_01\nATGGACCTGTAA...'}
                    required
                    spellCheck={false}
                    style={{
                      fontFamily: 'monospace',
                      fontSize: '0.88rem',
                      resize: 'vertical',
                    }}
                  />

                  <div className="d-flex justify-content-between mt-2">
                    <small className="text-secondary">
                      Secuencia obtenida del experimento.
                    </small>
                    <small className="fw-semibold">{longitudMuestra} nt</small>
                  </div>
                </Form.Group>
              </Col>
            </Row>

            <hr className="my-4" />

            <h5 className="fw-bold mb-1">2. Configuración del análisis</h5>

            <p className="text-secondary small mb-3">
              Selecciona el nivel de análisis que deseas realizar.
            </p>

            <Row className="g-3">
              <Col md={6}>
                <Card
                  className={`h-100 ${tipoAnalisis === 'basico' ? 'border-primary' : 'border'}`}
                  style={{
                    cursor: 'pointer',
                    backgroundColor: tipoAnalisis === 'basico' ? '#f5f8ff' : 'white',
                  }}
                  onClick={() => setTipoAnalisis('basico')}
                >
                  <Card.Body>
                    <Form.Check
                      type="radio"
                      name="tipoAnalisis"
                      id="analisisBasico"
                      checked={tipoAnalisis === 'basico'}
                      onChange={() => setTipoAnalisis('basico')}
                      label={<strong>Análisis básico</strong>}
                    />

                    <p className="text-secondary small mt-2 mb-0">
                      Identifica sustituciones, inserciones y deleciones.
                    </p>
                  </Card.Body>
                </Card>
              </Col>

              <Col md={6}>
                <Card
                  className={`h-100 ${tipoAnalisis === 'avanzado' ? 'border-primary' : 'border'}`}
                  style={{
                    cursor: 'pointer',
                    backgroundColor: tipoAnalisis === 'avanzado' ? '#f5f8ff' : 'white',
                  }}
                  onClick={() => setTipoAnalisis('avanzado')}
                >
                  <Card.Body>
                    <Form.Check
                      type="radio"
                      name="tipoAnalisis"
                      id="analisisAvanzado"
                      checked={tipoAnalisis === 'avanzado'}
                      onChange={() => setTipoAnalisis('avanzado')}
                      label={<strong>Análisis avanzado</strong>}
                    />

                    <p className="text-secondary small mt-2 mb-0">
                      Incluye CDS, traducción proteica y consecuencias moleculares.
                    </p>
                  </Card.Body>
                </Card>
              </Col>
            </Row>

            {/* CONFIGURACIÓN CDS */}

            {tipoAnalisis === 'avanzado' && (
              <Card className="border mt-3">
                <Card.Body>
                  <h6 className="fw-bold mb-3">
                    <i className="fas fa-sliders-h me-2 text-primary"></i>
                    Configuración de la región codificante (CDS)
                  </h6>

                  <Form.Group className="mb-3">
                    <Form.Label className="fw-semibold">
                      Método de identificación del CDS
                    </Form.Label>

                    <Form.Select
                      value={metodoCds}
                      onChange={(e) => setMetodoCds(e.target.value)}
                    >
                      <option value="primer_atg">
                        Detección automática del primer ATG
                      </option>
                      <option value="manual">
                        Definir coordenadas manualmente
                      </option>
                    </Form.Select>

                    <Form.Text className="text-muted">
                      El CDS corresponde a la región codificante que será traducida.
                    </Form.Text>
                  </Form.Group>

                  {metodoCds === 'primer_atg' && (
                    <Alert variant="info" className="mb-0 small">
                      El sistema buscará el primer codón ATG en la secuencia
                      de referencia. Esta aproximación debe revisarse según
                      el transcrito utilizado.
                    </Alert>
                  )}

                  {metodoCds === 'manual' && (
                    <>
                      <Alert variant="warning" className="small">
                        Introduce las coordenadas del CDS tomando como referencia
                        la primera base de la secuencia ingresada. Las posiciones
                        son inclusivas y comienzan en 1.
                      </Alert>

                      <Row className="g-3">
                        <Col md={4}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">
                              Inicio del CDS
                            </Form.Label>
                            <Form.Control
                              type="number"
                              min="1"
                              value={inicioCds}
                              onChange={(e) => setInicioCds(e.target.value)}
                              required
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">
                              Final del CDS
                            </Form.Label>
                            <Form.Control
                              type="number"
                              min="1"
                              value={finCds}
                              onChange={(e) => setFinCds(e.target.value)}
                              placeholder="Ej. 392"
                              required
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">
                              Marco de lectura
                            </Form.Label>
                            <Form.Select
                              value={marcoLectura}
                              onChange={(e) => setMarcoLectura(e.target.value)}
                            >
                              <option value="1">Marco +1</option>
                              <option value="2">Marco +2</option>
                              <option value="3">Marco +3</option>
                            </Form.Select>
                          </Form.Group>
                        </Col>
                      </Row>
                    </>
                  )}
                </Card.Body>
              </Card>
            )}

            <div className="d-flex flex-wrap gap-2 mt-4">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={
                  cargando ||
                  !secuenciaReferencia.trim() ||
                  !secuenciaMuestra.trim()
                }
              >
                {cargando ? (
                  <>
                    <Spinner size="sm" className="me-2" />
                    Analizando secuencias...
                  </>
                ) : (
                  <>
                    <i className="fas fa-microscope me-2"></i>
                    Ejecutar análisis
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline-secondary"
                onClick={limpiarFormulario}
                disabled={cargando}
              >
                <i className="fas fa-eraser me-2"></i>
                Limpiar formulario
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>

      {/* ERROR */}

      {error && (
        <Alert variant="danger" className="shadow-sm">
          <i className="fas fa-exclamation-circle me-2"></i>
          {error}
        </Alert>
      )}

      {/* ======================================================
          RESULTADOS
      ====================================================== */}

      {resultado && (
        <div id="resultados-analisis">

          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <div>
              <h4 className="fw-bold mb-1" style={{ color: '#0b1b4d' }}>
                <i className="fas fa-chart-bar me-2"></i>
                Resultados del análisis
              </h4>

              <small className="text-secondary">
                Tipo de análisis:{' '}
                {resultado.tipo_analisis === 'basico' || tipoAnalisis === 'basico'
                  ? 'Básico'
                  : 'Avanzado'}
              </small>
            </div>

            <Badge bg="success" className="px-3 py-2">
              Análisis completado
            </Badge>
          </div>

          {/* RESUMEN GENERAL */}

          <Card className="border-0 shadow-sm mb-4">
            <Card.Body className="p-3 p-lg-4">
              <h5 className="fw-bold mb-3">Resumen general</h5>

              <Row className="g-3">
                <Col sm={6} xl={3}>
                  <div className="bg-light rounded-3 p-3 h-100">
                    <small className="text-secondary">Variantes detectadas</small>
                    <h3 className="fw-bold mb-0 mt-1">
                      {resultado.total_variantes ?? variantes.length}
                    </h3>
                  </div>
                </Col>

                <Col sm={6} xl={3}>
                  <div className="bg-light rounded-3 p-3 h-100">
                    <small className="text-secondary">Identidad porcentual</small>
                    <h3 className="fw-bold mb-2 mt-1">
                      {resultado.identidad_porcentual ?? 0}%
                    </h3>
                    <ProgressBar
                      now={identidadVisual}
                      variant="info"
                      style={{ height: 6 }}
                    />
                    {variantes.length > 0 && identidad >= 100 && (
                      <small className="text-warning d-block mt-2">
                        Hay variantes detectadas aunque la identidad sea 100 %.
                      </small>
                    )}
                  </div>
                </Col>

                <Col sm={6} xl={3}>
                  <div className="bg-light rounded-3 p-3 h-100">
                    <small className="text-secondary">Longitud de referencia</small>
                    <h3 className="fw-bold mb-0 mt-1">
                      {resultado.longitud_referencia ?? longitudReferencia}
                    </h3>
                    <small className="text-secondary">Nucleótidos</small>
                  </div>
                </Col>

                <Col sm={6} xl={3}>
                  <div className="bg-light rounded-3 p-3 h-100">
                    <small className="text-secondary">Longitud experimental</small>
                    <h3 className="fw-bold mb-0 mt-1">
                      {resultado.longitud_muestra ?? longitudMuestra}
                    </h3>
                    <small className="text-secondary">Nucleótidos</small>
                  </div>
                </Col>
              </Row>

              <hr className="my-4" />

              <h6 className="fw-bold mb-3">Distribución de variantes</h6>

              <Row className="g-3">
                <Col md={4}>
                  <div className="border-start border-warning border-4 rounded bg-light p-3">
                    <small className="text-secondary">Sustituciones</small>
                    <h4 className="fw-bold mb-0">{resumen.sustituciones ?? 0}</h4>
                  </div>
                </Col>

                <Col md={4}>
                  <div className="border-start border-success border-4 rounded bg-light p-3">
                    <small className="text-secondary">Inserciones</small>
                    <h4 className="fw-bold mb-0">{resumen.inserciones ?? 0}</h4>
                  </div>
                </Col>

                <Col md={4}>
                  <div className="border-start border-danger border-4 rounded bg-light p-3">
                    <small className="text-secondary">Deleciones</small>
                    <h4 className="fw-bold mb-0">{resumen.deleciones ?? 0}</h4>
                  </div>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          {/* TABLA DE VARIANTES */}

          <Card className="border-0 shadow-sm mb-4">
            <Card.Body className="p-3 p-lg-4">
              <h5 className="fw-bold mb-3">
                <i className="fas fa-list-ul text-primary me-2"></i>
                Variantes identificadas
              </h5>

              {variantes.length === 0 ? (
                <Alert variant="success" className="mb-0">
                  No se detectaron diferencias entre las secuencias comparadas.
                </Alert>
              ) : (
                <div className="table-responsive">
                  <Table bordered hover className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Tipo</th>
                        <th>Posición inicial</th>
                        <th>Posición final</th>
                        <th>Referencia</th>
                        <th>Alternativa</th>
                        <th>Longitud</th>
                      </tr>
                    </thead>

                    <tbody>
                      {variantes.map((variante, indice) => (
                        <tr key={`${variante.posicion_inicio}-${indice}`}>
                          <td>
                            <Badge bg={obtenerColorVariante(variante.tipo)}>
                              {obtenerNombreVariante(variante.tipo)}
                            </Badge>
                          </td>
                          <td>{variante.posicion_inicio ?? '—'}</td>
                          <td>{variante.posicion_fin ?? '—'}</td>
                          <td><code>{variante.referencia || '—'}</code></td>
                          <td><code>{variante.alternativa || '—'}</code></td>
                          <td>{variante.longitud ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              )}
            </Card.Body>
          </Card>

          {/* ======================================================
              ANÁLISIS AVANZADO
          ====================================================== */}

          {tipoAnalisis === 'avanzado' && (
            <>
              <Card className="border-0 shadow-sm mb-4">
                <Card.Body className="p-3 p-lg-4">

                  <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
                    <div>
                      <h5 className="fw-bold mb-1">
                        <i className="fas fa-dna text-primary me-2"></i>
                        Consecuencias sobre la proteína
                      </h5>
                      <p className="text-secondary small mb-0">
                        Comparación de la traducción del CDS de referencia y de la muestra.
                      </p>
                    </div>

                    <Badge bg="primary">Análisis avanzado</Badge>
                  </div>

                  {!avanzado ? (
                    <Alert variant="warning">
                      El servidor no devolvió información del análisis proteico.
                    </Alert>
                  ) : (
                    <>
                      {/* RESUMEN DE CONSECUENCIAS DESTACADO */}

                      <div className="mb-4">
                        <h5 className="fw-bold mb-3">
                          Resumen de consecuencias moleculares
                        </h5>

                        {consecuenciasVisibles.length > 0 ? (
                          <Row className="g-3">
                            {consecuenciasVisibles.map(([tipo, cantidad]) => (
                              <Col xs={12} sm={6} lg={4} key={tipo}>
                                <div
                                  className="border rounded-3 p-3 h-100"
                                  style={{
                                    borderLeft: `5px solid ${
                                      obtenerColorConsecuencia(tipo) === 'success'
                                        ? '#198754'
                                        : obtenerColorConsecuencia(tipo) === 'warning'
                                          ? '#ffc107'
                                          : obtenerColorConsecuencia(tipo) === 'danger'
                                            ? '#dc3545'
                                            : '#0d6efd'
                                    }`,
                                  }}
                                >
                                  <div className="d-flex justify-content-between align-items-center gap-2">
                                    <div className="fw-semibold">
                                      {obtenerEtiquetaConsecuencia(tipo)}
                                    </div>
                                    <Badge
                                      bg={obtenerColorConsecuencia(tipo)}
                                      className="fs-5"
                                    >
                                      {cantidad}
                                    </Badge>
                                  </div>
                                </div>
                              </Col>
                            ))}
                          </Row>
                        ) : (
                          <Alert variant="secondary" className="mb-0">
                            El backend no proporcionó un resumen de consecuencias
                            moleculares para este análisis.
                          </Alert>
                        )}

                        {/* FRAMESHIFT: DOS INDICADORES DIFERENCIADOS */}

                        {(eventosFrameshift > 0 || codonesAfectadosFrameshift > 0) && (
                          <Card className="border-danger mt-3">
                            <Card.Body>
                              <h6 className="fw-bold text-danger mb-3">
                                <i className="fas fa-random me-2"></i>
                                Alteración del marco de lectura
                              </h6>

                              <Row className="g-3">
                                <Col md={6}>
                                  <div className="bg-light rounded-3 p-3 h-100">
                                    <small className="text-secondary">
                                      Eventos frameshift detectados
                                    </small>
                                    <div className="fs-2 fw-bold">
                                      {eventosFrameshift}
                                    </div>
                                    <small className="text-secondary">
                                      Inserciones o deleciones que desplazan
                                      el marco de lectura.
                                    </small>
                                  </div>
                                </Col>

                                <Col md={6}>
                                  <div className="bg-light rounded-3 p-3 h-100">
                                    <small className="text-secondary">
                                      Codones afectados
                                    </small>
                                    <div className="fs-2 fw-bold">
                                      {codonesAfectadosFrameshift}
                                    </div>
                                    <small className="text-secondary">
                                      Codones señalados por el análisis como
                                      afectados por el desplazamiento.
                                    </small>
                                  </div>
                                </Col>
                              </Row>
                            </Card.Body>
                          </Card>
                        )}
                      </div>

                      {/* SECUENCIAS PROTEICAS RESALTADAS */}

                      <div className="mt-4">
                        <h5 className="fw-bold mb-2">
                          Secuencias de aminoácidos
                        </h5>

                        <p className="small text-secondary">
                          Los residuos resaltados indican diferencias entre
                          las secuencias proteicas. El número de posición
                          corresponde a la posición del aminoácido en la proteína.
                        </p>

                        {haySecuenciasProteicas ? (
                          <>
                            <Row className="g-3">
                              <Col lg={6}>
                                <SecuenciaProteica
                                  titulo="Proteína de referencia"
                                  secuencia={proteinaReferencia}
                                  posiciones={posicionesReferencia}
                                  color="#6f42c1"
                                />
                              </Col>

                              <Col lg={6}>
                                <SecuenciaProteica
                                  titulo="Proteína de la muestra"
                                  secuencia={proteinaMuestra}
                                  posiciones={posicionesMuestra}
                                  color="#dc3545"
                                />
                              </Col>
                            </Row>

                            <div className="d-flex flex-wrap gap-3 mt-3 small">
                              <span>
                                <span
                                  className="d-inline-block rounded me-1"
                                  style={{
                                    width: 13,
                                    height: 13,
                                    background: '#6f42c1',
                                  }}
                                ></span>
                                Diferencia resaltada en referencia
                              </span>

                              <span>
                                <span
                                  className="d-inline-block rounded me-1"
                                  style={{
                                    width: 13,
                                    height: 13,
                                    background: '#dc3545',
                                  }}
                                ></span>
                                Diferencia resaltada en muestra
                              </span>
                            </div>

                            <Alert
                              variant={hayCambioProteico ? 'warning' : 'success'}
                              className="mt-3 mb-0"
                            >
                              <strong>
                                {hayCambioProteico
                                  ? 'Se detectaron diferencias en la secuencia de aminoácidos.'
                                  : 'Las secuencias proteicas son idénticas.'}
                              </strong>
                            </Alert>
                          </>
                        ) : (
                          <Alert variant="secondary">
                            No se recibieron las dos secuencias proteicas para comparar.
                          </Alert>
                        )}

                        <TablaAminoacidos />
                      </div>

                      {/* CAMBIOS INDIVIDUALES */}

                      <div className="mt-4">
                        <h5 className="fw-bold mb-3">
                          Localización y detalle de los cambios proteicos
                        </h5>

                        {diferenciasProteicas.length > 0 ? (
                          <div className="d-flex flex-column gap-3">
                            {diferenciasProteicas.map((diferencia, indice) => {
                              const consecuencia =
                                diferencia.consecuencia || 'sin_clasificar'

                              const posicionCodon = obtenerPosicionCodon(diferencia)

                              const aminoacidoRef =
                                diferencia.aminoacido_referencia ||
                                diferencia.detalle_aminoacido_referencia?.codigo ||
                                ''

                              const aminoacidoAlt =
                                diferencia.aminoacido_alternativo ||
                                diferencia.detalle_aminoacido_alternativo?.codigo ||
                                ''

                              const aaRef = obtenerAminoacido(aminoacidoRef)
                              const aaAlt = obtenerAminoacido(aminoacidoAlt)

                              const posicionNucleotido =
                                posicionCodon &&
                                coordenadasCds.inicio
                                  ? Number(coordenadasCds.inicio) +
                                    (posicionCodon - 1) * 3 +
                                    (Number(coordenadasCds.marco_lectura || marcoLectura) - 1)
                                  : null

                              const interpretacion =
                                diferencia.interpretacion ||
                                diferencia.descripcion ||
                                ''

                              return (
                                <Card
                                  key={`${consecuencia}-${posicionCodon || indice}-${indice}`}
                                  className="border"
                                >
                                  <Card.Body>
                                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                                      <div>
                                        <h6 className="fw-bold mb-1">
                                          Cambio {indice + 1}
                                        </h6>

                                        {posicionCodon && (
                                          <span className="small text-secondary">
                                            Codón número {posicionCodon}
                                            {posicionNucleotido
                                              ? ` · Posición aproximada en la secuencia: ${posicionNucleotido}-${posicionNucleotido + 2}`
                                              : ''}
                                          </span>
                                        )}
                                      </div>

                                      <Badge
                                        bg={obtenerColorConsecuencia(consecuencia)}
                                        className="px-3 py-2"
                                      >
                                        {obtenerEtiquetaConsecuencia(consecuencia)}
                                      </Badge>
                                    </div>

                                    <Row className="g-3">
                                      <Col md={6}>
                                        <div className="bg-light rounded-3 p-3 h-100">
                                          <small className="text-secondary d-block">
                                            Codón de referencia
                                          </small>

                                          <code className="fs-4">
                                            {diferencia.codon_referencia || '—'}
                                          </code>

                                          <div className="fw-semibold mt-1">
                                            {diferencia.nombre_aminoacido_referencia ||
                                              diferencia.detalle_aminoacido_referencia?.nombre ||
                                              aaRef.nombre}
                                          </div>

                                          <small className="text-secondary">
                                            Código: {aaRef.uno} / {aaRef.tres}
                                          </small>
                                        </div>
                                      </Col>

                                      <Col md={6}>
                                        <div className="bg-light rounded-3 p-3 h-100">
                                          <small className="text-secondary d-block">
                                            Codón alternativo
                                          </small>

                                          <code className="fs-4">
                                            {diferencia.codon_alternativo || '—'}
                                          </code>

                                          <div className="fw-semibold mt-1">
                                            {diferencia.nombre_aminoacido_alternativo ||
                                              diferencia.detalle_aminoacido_alternativo?.nombre ||
                                              aaAlt.nombre}
                                          </div>

                                          <small className="text-secondary">
                                            Código: {aaAlt.uno} / {aaAlt.tres}
                                          </small>
                                        </div>
                                      </Col>
                                    </Row>

                                    {interpretacion && (
                                      <div className="border rounded-3 p-3 mt-3">
                                        <strong className="d-block mb-1">
                                          Interpretación
                                        </strong>
                                        <span className="text-secondary">
                                          {interpretacion}
                                        </span>
                                      </div>
                                    )}

                                    {(diferencia.detalle_aminoacido_referencia ||
                                      diferencia.detalle_aminoacido_alternativo) && (
                                      <Accordion className="mt-3">
                                        <Accordion.Item eventKey={`prop-${indice}`}>
                                          <Accordion.Header>
                                            Consultar propiedades fisicoquímicas
                                          </Accordion.Header>

                                          <Accordion.Body>
                                            <Row className="g-3">
                                              <Col md={6}>
                                                <DetalleAminoacido
                                                  titulo="Aminoácido de referencia"
                                                  detalle={diferencia.detalle_aminoacido_referencia}
                                                />
                                              </Col>

                                              <Col md={6}>
                                                <DetalleAminoacido
                                                  titulo="Aminoácido alternativo"
                                                  detalle={diferencia.detalle_aminoacido_alternativo}
                                                />
                                              </Col>
                                            </Row>
                                          </Accordion.Body>
                                        </Accordion.Item>
                                      </Accordion>
                                    )}
                                  </Card.Body>
                                </Card>
                              )
                            })}
                          </div>
                        ) : (
                          <Alert variant="secondary" className="mb-0">
                            {hayCambioProteico
                              ? 'Las secuencias proteicas son diferentes. Las diferencias observadas están resaltadas en las secuencias.'
                              : hayCambioProteico === false
                                ? 'No se detectaron cambios en la secuencia de aminoácidos. Si hay sustituciones, pueden ser sinónimas.'
                                : 'El backend no proporcionó información individual de las diferencias proteicas.'}
                          </Alert>
                        )}
                      </div>
                    </>
                  )}
                </Card.Body>
              </Card>

              {/* INFORMACIÓN TÉCNICA */}

              <Accordion className="mb-4">
                <Accordion.Item eventKey="tecnica">
                  <Accordion.Header>
                    Información técnica del análisis
                  </Accordion.Header>

                  <Accordion.Body>
                    {avanzado && (
                      <>
                        <Row className="g-3 mb-4">
                          <Col sm={6} md={3}>
                            <small className="text-secondary d-block">
                              Método CDS
                            </small>
                            <strong>
                              {formatearNombre(avanzado.metodo_cds || 'No especificado')}
                            </strong>
                          </Col>

                          <Col sm={6} md={3}>
                            <small className="text-secondary d-block">
                              Inicio CDS
                            </small>
                            <strong>{coordenadasCds.inicio ?? '—'}</strong>
                          </Col>

                          <Col sm={6} md={3}>
                            <small className="text-secondary d-block">
                              Final CDS
                            </small>
                            <strong>{coordenadasCds.fin ?? '—'}</strong>
                          </Col>

                          <Col sm={6} md={3}>
                            <small className="text-secondary d-block">
                              Marco de lectura
                            </small>
                            <strong>
                              {coordenadasCds.marco_lectura ??
                                avanzado.marco_lectura ??
                                '—'}
                            </strong>
                          </Col>
                        </Row>

                        <div className="mb-3">
                          <strong className="small d-block mb-1">
                            CDS de referencia
                          </strong>
                          <pre
                            className="bg-light rounded p-2 mb-0 text-break"
                            style={{
                              whiteSpace: 'pre-wrap',
                              overflowWrap: 'anywhere',
                              fontSize: '0.82rem',
                            }}
                          >
                            {avanzado.cds_referencia || 'No disponible'}
                          </pre>
                        </div>

                        <div className="mb-3">
                          <strong className="small d-block mb-1">
                            CDS de la muestra
                          </strong>
                          <pre
                            className="bg-light rounded p-2 mb-0 text-break"
                            style={{
                              whiteSpace: 'pre-wrap',
                              overflowWrap: 'anywhere',
                              fontSize: '0.82rem',
                            }}
                          >
                            {avanzado.cds_muestra || 'No disponible'}
                          </pre>
                        </div>

                        <div className="small text-secondary">
                          Variantes incluidas en CDS:{' '}
                          {Array.isArray(avanzado.variantes_en_cds)
                            ? avanzado.variantes_en_cds.length
                            : 0}
                        </div>
                      </>
                    )}

                    {analisisMarco && (
                      <>
                        <hr />
                        <h6 className="fw-bold">
                          Análisis del marco de lectura
                        </h6>
                        <MostrarDatos datos={analisisMarco} />
                      </>
                    )}

                    {advertenciasUnicas.length > 0 && (
                      <>
                        <hr />
                        <h6 className="fw-bold">Advertencias técnicas</h6>
                        <ul className="mb-0">
                          {advertenciasUnicas.map((advertencia, indice) => (
                            <li key={indice}>{advertencia}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </Accordion.Body>
                </Accordion.Item>
              </Accordion>
            </>
          )}

          {/* ALINEAMIENTO */}

          <Accordion className="mb-4">
            <Accordion.Item eventKey="alineamiento">
              <Accordion.Header>
                Alineamiento de secuencias
              </Accordion.Header>

              <Accordion.Body>
                <p className="text-secondary small">
                  Representación de las secuencias alineadas para facilitar
                  la observación de diferencias.
                </p>

                {alineamiento.referencia && alineamiento.muestra ? (
                  <>
                    <div className="bg-light rounded-3 p-3 mb-3">
                      <strong className="small d-block mb-2">
                        Secuencia de referencia
                      </strong>

                      <pre
                        className="mb-3 text-break"
                        style={{
                          whiteSpace: 'pre-wrap',
                          overflowWrap: 'anywhere',
                          fontSize: '0.82rem',
                        }}
                      >
                        {alineamiento.referencia}
                      </pre>

                      <strong className="small d-block mb-2">
                        Secuencia experimental
                      </strong>

                      <pre
                        className="mb-0 text-break"
                        style={{
                          whiteSpace: 'pre-wrap',
                          overflowWrap: 'anywhere',
                          fontSize: '0.82rem',
                        }}
                      >
                        {alineamiento.muestra}
                      </pre>
                    </div>

                    {alineamiento.truncado && (
                      <Alert variant="warning" className="small">
                        El alineamiento fue recortado para su visualización.
                      </Alert>
                    )}
                  </>
                ) : (
                  <Alert variant="secondary" className="mb-0">
                    No hay información de alineamiento disponible.
                  </Alert>
                )}

                <hr />

                <div className="small text-secondary">
                  <div>
                    <strong>Algoritmo:</strong>{' '}
                    {resultado.parametros?.algoritmo || 'No especificado'}
                  </div>

                  <div>
                    <strong>Puntuación:</strong>{' '}
                    {resultado.puntuacion_alineamiento ?? 'No disponible'}
                  </div>
                </div>
              </Accordion.Body>
            </Accordion.Item>
          </Accordion>

          {/* CONSIDERACIONES CIENTÍFICAS: UNA SOLA VEZ */}

          <Alert variant="secondary" className="small">
            <strong>
              <i className="fas fa-info-circle me-2"></i>
              Consideraciones científicas
            </strong>

            <p className="mb-0 mt-2">
              El resultado identifica diferencias entre las secuencias,
              pero no determina la patogenicidad de las variantes ni constituye
              un diagnóstico clínico. La clasificación de consecuencias
              moleculares y la comparación de propiedades fisicoquímicas
              son descriptores orientativos y no predicen por sí solos
              la función, benignidad o patogenicidad de una variante.
            </p>
          </Alert>
        </div>
      )}
    </Container>
  )
}
