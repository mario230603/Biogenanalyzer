
import { useState } from 'react'
import { Container, Card, Form, Button, Alert, Spinner, Table, Row, Col } from 'react-bootstrap'
import { analizarVariantes } from '../services/api'

export default function Analisis() {
  const [secuenciaReferencia, setSecuenciaReferencia] = useState('')
  const [secuenciaMuestra, setSecuenciaMuestra] = useState('')
  const [resultado, setResultado] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')

  const ejecutarAnalisis = async (event) => {
    event.preventDefault()

    setCargando(true)
    setError('')
    setResultado(null)

    try {
      const datos = await analizarVariantes(
        secuenciaReferencia,
        secuenciaMuestra
      )

      setResultado(datos)
    } catch (err) {
      setError(err.message || 'Ocurrió un error al analizar las secuencias.')
    } finally {
      setCargando(false)
    }
  }

  const limpiarFormulario = () => {
    setSecuenciaReferencia('')
    setSecuenciaMuestra('')
    setResultado(null)
    setError('')
  }

  const obtenerColorVariante = (tipo) => {
    switch (tipo) {
      case 'sustitucion':
        return 'warning'
      case 'insercion':
        return 'success'
      case 'delecion':
        return 'danger'
      default:
        return 'secondary'
    }
  }

  const obtenerNombreVariante = (tipo) => {
    switch (tipo) {
      case 'sustitucion':
        return 'Sustitución'
      case 'insercion':
        return 'Inserción'
      case 'delecion':
        return 'Deleción'
      default:
        return tipo
    }
  }

  return (
    <Container fluid className="py-3">
      <div className="mb-4">
        <h2 className="fw-bold" style={{ color: '#0b1b4d' }}>
          <i className="fas fa-dna me-2"></i>
          Detector de Variantes Genéticas
        </h2>

        <p className="text-secondary">
          Compara una secuencia de referencia con una secuencia experimental
          para identificar sustituciones, inserciones y deleciones.
        </p>
      </div>

      <Card className="shadow-sm border-0 mb-4">
        <Card.Body className="p-4">
          <h5 className="fw-bold mb-3">Secuencias de entrada</h5>

          <Form onSubmit={ejecutarAnalisis}>
            <Row>
              <Col md={6} className="mb-3">
                <Form.Group>
                  <Form.Label className="fw-semibold">
                    Secuencia de referencia
                  </Form.Label>

                  <Form.Control
                    as="textarea"
                    rows={7}
                    value={secuenciaReferencia}
                    onChange={(e) => setSecuenciaReferencia(e.target.value)}
                    placeholder="Pega aquí la secuencia de referencia o su registro FASTA..."
                    required
                  />

                  <Form.Text className="text-muted">
                    Secuencia de referencia o tipo silvestre.
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={6} className="mb-3">
                <Form.Group>
                  <Form.Label className="fw-semibold">
                    Secuencia experimental
                  </Form.Label>

                  <Form.Control
                    as="textarea"
                    rows={7}
                    value={secuenciaMuestra}
                    onChange={(e) => setSecuenciaMuestra(e.target.value)}
                    placeholder="Pega aquí la secuencia experimental o su registro FASTA..."
                    required
                  />

                  <Form.Text className="text-muted">
                    Secuencia que se desea comparar con la referencia.
                  </Form.Text>
                </Form.Group>
              </Col>
            </Row>

            <div className="d-flex flex-wrap gap-2">
              <Button
                type="submit"
                variant="primary"
                disabled={cargando || !secuenciaReferencia.trim() || !secuenciaMuestra.trim()}
              >
                {cargando ? (
                  <>
                    <Spinner size="sm" className="me-2" />
                    Analizando...
                  </>
                ) : (
                  <>
                    <i className="fas fa-search me-2"></i>
                    Analizar variantes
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
                Limpiar
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>

      {error && (
        <Alert variant="danger" className="mb-4">
          <i className="fas fa-exclamation-circle me-2"></i>
          {error}
        </Alert>
      )}

      {resultado && (
        <>
          <Card className="shadow-sm border-0 mb-4">
            <Card.Body className="p-4">
              <h5 className="fw-bold mb-3">Resumen del análisis</h5>

              <Row className="g-3">
                <Col md={3}>
                  <div className="bg-light rounded p-3 h-100">
                    <div className="text-secondary small">Variantes detectadas</div>
                    <h3 className="fw-bold mb-0">{resultado.total_variantes}</h3>
                  </div>
                </Col>

                <Col md={3}>
                  <div className="bg-light rounded p-3 h-100">
                    <div className="text-secondary small">Identidad</div>
                    <h3 className="fw-bold mb-0">
                      {resultado.identidad_porcentual}%
                    </h3>
                  </div>
                </Col>

                <Col md={3}>
                  <div className="bg-light rounded p-3 h-100">
                    <div className="text-secondary small">Longitud de referencia</div>
                    <h3 className="fw-bold mb-0">
                      {resultado.longitud_referencia}
                    </h3>
                  </div>
                </Col>

                <Col md={3}>
                  <div className="bg-light rounded p-3 h-100">
                    <div className="text-secondary small">Longitud experimental</div>
                    <h3 className="fw-bold mb-0">
                      {resultado.longitud_muestra}
                    </h3>
                  </div>
                </Col>
              </Row>

              <hr />

              <h6 className="fw-bold mb-3">Distribución de variantes</h6>

              <Row className="g-3">
                <Col md={4}>
                  <Alert variant="warning" className="mb-0">
                    <strong>Sustituciones:</strong>{' '}
                    {resultado.resumen.sustituciones}
                  </Alert>
                </Col>

                <Col md={4}>
                  <Alert variant="success" className="mb-0">
                    <strong>Inserciones:</strong>{' '}
                    {resultado.resumen.inserciones}
                  </Alert>
                </Col>

                <Col md={4}>
                  <Alert variant="danger" className="mb-0">
                    <strong>Deleciones:</strong>{' '}
                    {resultado.resumen.deleciones}
                  </Alert>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          <Card className="shadow-sm border-0 mb-4">
            <Card.Body className="p-4">
              <h5 className="fw-bold mb-3">Variantes identificadas</h5>

              {resultado.variantes.length === 0 ? (
                <Alert variant="success" className="mb-0">
                  No se detectaron diferencias entre las secuencias comparadas.
                </Alert>
              ) : (
                <div className="table-responsive">
                  <Table bordered hover responsive className="align-middle mb-0">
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
                      {resultado.variantes.map((variante, indice) => (
                        <tr key={indice}>
                          <td>
                            <span className={`badge text-bg-${obtenerColorVariante(variante.tipo)}`}>
                              {obtenerNombreVariante(variante.tipo)}
                            </span>
                          </td>
                          <td>{variante.posicion_inicio}</td>
                          <td>{variante.posicion_fin}</td>
                          <td>{variante.referencia}</td>
                          <td>{variante.alternativa}</td>
                          <td>{variante.longitud}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              )}
            </Card.Body>
          </Card>

          <Card className="shadow-sm border-0 mb-4">
            <Card.Body className="p-4">
              <h5 className="fw-bold mb-3">Alineamiento de secuencias</h5>

              <p className="text-secondary small">
                Las secuencias se muestran alineadas para facilitar la
                identificación de las diferencias.
              </p>

              <div className="bg-light rounded p-3 mb-3">
                <div className="fw-semibold mb-1">Referencia</div>
                <pre className="mb-3 text-break">{resultado.alineamiento.referencia}</pre>

                <div className="fw-semibold mb-1">Experimental</div>
                <pre className="mb-0 text-break">{resultado.alineamiento.muestra}</pre>
              </div>

              {resultado.alineamiento.truncado && (
                <Alert variant="warning">
                  El alineamiento se ha recortado para su visualización.
                </Alert>
              )}

              <div className="small text-secondary">
                <div>
                  <strong>Algoritmo:</strong> {resultado.parametros.algoritmo}
                </div>
                <div>
                  <strong>Puntuación del alineamiento:</strong>{' '}
                  {resultado.puntuacion_alineamiento}
                </div>
              </div>
            </Card.Body>
          </Card>

          <Alert variant="info">
            <strong>Consideraciones científicas:</strong>
            <p className="mb-0 mt-2">{resultado.advertencia}</p>
          </Alert>
        </>
      )}
    </Container>
  )
}
