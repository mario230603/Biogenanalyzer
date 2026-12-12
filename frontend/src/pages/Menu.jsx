import { Row, Col, Card, Button } from 'react-bootstrap'
import { useNavigate } from 'react-router-dom'

export default function Menu() {
  const navigate = useNavigate()

  // Información de las tarjetas del menú principal.
  const funciones = [
    {
      titulo: 'Análisis de Variantes Genéticas',
      descripcion:
        'Compara una secuencia de referencia con una secuencia experimental, identifica sustituciones, inserciones y deleciones, y analiza sus posibles consecuencias sobre las proteinas.',
      imagen: '/analisis.jpg',
      icono: 'fa-dna',
      ruta: '/analisis',
    },
    {
      titulo: 'Predicción de riesgo de diabetes',
      descripcion:
        'Estima el riesgo de diabetes a partir de variables personales, hábitos y un modelo de Machine Learning.',
      imagen: '/diabetes.jpg',
      icono: 'fa-heart-pulse',
      ruta: '/riesgo',
    },
    {
      titulo: 'Consulta y Análisis Genómico y Proteico',
      descripcion:
        'Consulta genes, secuencias y anotaciones funcionales mediante bases de datos y servicios bioinformáticos como NCBI y UniProt.',
      imagen: '/ncbi.webp',
      icono: 'fa-database',
      ruta: '/ncbi',
    },
  ]

  return (
    <>
      {/* TARJETA DE BIENVENIDA */}
      <Card
        className="border-0 mb-4"
        style={{
          backgroundColor: '#e5e7eb',
          borderRadius: '15px',
        }}
      >
        <Card.Body
          className="d-flex flex-column flex-lg-row
                     align-items-center gap-4 p-4"
        >
          <img
            src="/dna.jpg"
            alt="Representación de información genética"
            style={{
              width: '260px',
              maxWidth: '100%',
              height: '180px',
              objectFit: 'cover',
              borderRadius: '15px',
            }}
          />

          <div>
            <h1 className="fw-bold mb-3" style={{ color: '#0b1b4d' }}>
              Bienvenido a BioGenAnalyzer
            </h1>

            <p className="fs-5 text-secondary mb-0">
              Plataforma bioinformática para el análisis de variantes
              genéticas, la consulta de información genómica y proteica, y la
              estimación experimental del riesgo de diabetes mediante Machine
              Learning.
            </p>
          </div>
        </Card.Body>
      </Card>

      {/* SECCIÓN DE FUNCIONES */}
      <h2 className="mb-4 fw-bold" style={{ color: '#0b1b4d' }}>
        Módulos de la plataforma
      </h2>

      <Row className="g-4">
        {funciones.map((funcion) => (
          <Col key={funcion.ruta} md={6} lg={4}>
            <Card
              className="h-100 border-0 p-3 hover-card"
              style={{
                backgroundColor: '#e5e7eb',
                borderRadius: '15px',
              }}
            >
              {/* IMAGEN DE LA FUNCIÓN */}
              <img
                src={funcion.imagen}
                alt={funcion.titulo}
                loading="lazy"
                style={{
                  height: '150px',
                  width: '100%',
                  objectFit: 'cover',
                  borderRadius: '10px',
                }}
              />

              {/* INFORMACIÓN DE LA FUNCIÓN */}
              <Card.Body
                className="d-flex flex-column
                           text-center px-0 pb-0 pt-3"
              >
                <Card.Title className="fw-bold" style={{ color: '#0b1b4d' }}>
                  <i className={`fas ${funcion.icono} me-2 text-primary`}></i>
                  {funcion.titulo}
                </Card.Title>

                <Card.Text className="text-muted flex-grow-1">
                  {funcion.descripcion}
                </Card.Text>

                <Button
                  variant="primary"
                  className="w-100 fw-bold mt-2"
                  onClick={() => navigate(funcion.ruta)}
                  aria-label={`Ir al módulo: ${funcion.titulo}`}
                >
                  Ir al módulo
                </Button>
              </Card.Body>
            </Card>
          </Col>
        ))}
      </Row>

      {/* SUGERENCIA DE FLUJO DE TRABAJO */}
      <Card
        className="border-0 shadow-sm mt-4"
        style={{ borderRadius: '15px' }}
      >
        <Card.Body className="d-flex align-items-start gap-3">
          <i className="fas fa-lightbulb text-warning fs-4 mt-1"></i>
          <div className="small text-secondary">
            <strong className="text-dark">Flujo sugerido:</strong> busca un gen
            en el módulo de consulta genómica, abre la pestaña de mRNA y usa
            «Usar en el detector» para llevar la secuencia de referencia, con
            las coordenadas de su región codificante, al análisis de variantes.
          </div>
        </Card.Body>
      </Card>
    </>
  )
}