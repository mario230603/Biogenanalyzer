import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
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
// CONSTANTES
// ==========================================================

// Debe coincidir con LONGITUD_MAXIMA del backend (services/variantes.py).
const LONGITUD_MAXIMA = 5000
const AMINOACIDOS_POR_LINEA = 50
const COLUMNAS_ALINEAMIENTO = 60

// Tabla de respaldo. Si el backend envía `catalogo_aminoacidos`,
// ese catálogo tiene prioridad (única fuente de nombres).
const AMINOACIDOS = [
  { nombre: 'Alanina', tres: 'Ala', uno: 'A' },
  { nombre: 'Arginina', tres: 'Arg', uno: 'R' },
  { nombre: 'Asparagina', tres: 'Asn', uno: 'N' },
  { nombre: 'Aspartato', tres: 'Asp', uno: 'D' },
  { nombre: 'Cisteína', tres: 'Cys', uno: 'C' },
  { nombre: 'Glutamina', tres: 'Gln', uno: 'Q' },
  { nombre: 'Glutamato', tres: 'Glu', uno: 'E' },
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

const STOP = { nombre: 'Codón de terminación', tres: 'Ter', uno: '*' }

// Catálogo único de consecuencias: etiqueta, texto, color y comportamiento.
const CONSECUENCIAS = {
  sinonima: {
    etiqueta: 'Sinónimas',
    texto: 'El codón cambia, pero el aminoácido no.',
    color: 'success',
    cambiaProteina: false,
  },
  missense_conservadora: {
    etiqueta: 'Missense conservadoras',
    texto: 'Cambia el aminoácido; propiedades generales similares.',
    color: 'info',
    cambiaProteina: true,
  },
  missense_radical: {
    etiqueta: 'Missense radicales',
    texto: 'Cambia el aminoácido y sus propiedades generales.',
    color: 'warning',
    cambiaProteina: true,
  },
  nonsense: {
    etiqueta: 'Nonsense',
    texto: 'Aparece un STOP: la proteína puede truncarse.',
    color: 'danger',
    cambiaProteina: true,
  },
  perdida_stop: {
    etiqueta: 'Pérdida de STOP',
    texto: 'Se pierde el STOP; la proteína podría alargarse.',
    color: 'danger',
    cambiaProteina: true,
  },
  no_clasificable: {
    etiqueta: 'No clasificables',
    texto: 'Hay nucleótidos o codones ambiguos.',
    color: 'secondary',
    cambiaProteina: true,
  },
  insercion_aminoacidos: {
    etiqueta: 'Inserciones de aminoácidos',
    texto: 'Se añaden aminoácidos a la proteína.',
    color: 'warning',
    cambiaProteina: true,
  },
  delecion_aminoacidos: {
    etiqueta: 'Deleciones de aminoácidos',
    texto: 'Se pierden aminoácidos de la proteína.',
    color: 'warning',
    cambiaProteina: true,
  },
  stop_prematuro_en_frameshift: {
    etiqueta: 'STOP por frameshift',
    texto: 'STOP en una región con el marco desplazado.',
    color: 'danger',
    cambiaProteina: true,
  },
  afectado_por_frameshift: {
    etiqueta: 'Codones afectados por frameshift',
    texto: 'No se clasifican individualmente.',
    color: 'danger',
    cambiaProteina: true,
    agrupable: true,
  },
  posterior_a_stop_prematuro: {
    etiqueta: 'Posteriores a un STOP prematuro',
    texto: 'Diferencias después de un STOP; interpretación limitada.',
    color: 'secondary',
    cambiaProteina: true,
    agrupable: true,
  },
  frameshift: {
    etiqueta: 'Frameshift',
    texto: 'Un indel desplaza el marco de lectura.',
    color: 'danger',
    evento: true,
  },
  restauracion_marco: {
    etiqueta: 'Restauración del marco',
    texto: 'Un indel posterior recupera la fase.',
    color: 'primary',
    evento: true,
  },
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
    .replace(/\s/g, '').length
}

function normalizarLista(valor) {
  if (valor === null || valor === undefined || valor === '') return []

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

function infoConsecuencia(tipo) {
  return (
    CONSECUENCIAS[tipo] ?? {
      etiqueta: formatearNombre(tipo || 'Sin clasificar'),
      texto: '',
      color: 'secondary',
      cambiaProteina: true,
    }
  )
}

function obtenerColorVariante(tipo) {
  if (tipo === 'sustitucion') return 'warning'
  if (tipo === 'insercion') return 'success'
  if (tipo === 'delecion') return 'danger'
  return 'secondary'
}

function obtenerNombreVariante(tipo) {
  const nombres = {
    sustitucion: 'Sustitución',
    insercion: 'Inserción',
    delecion: 'Deleción',
  }
  return nombres[tipo] || formatearNombre(tipo)
}

// Posición legible de una variante de ADN.
function textoPosicionInicial(variante) {
  if (variante.tipo === 'insercion') {
    const p = Number(variante.posicion_inicio)
    return p === 0 ? 'antes de 1' : `entre ${p} y ${p + 1}`
  }
  return variante.posicion_inicio ?? '—'
}

// Información de un aminoácido: prioriza el catálogo del backend.
function infoAa(codigo, catalogo) {
  const letra = String(codigo || '').toUpperCase()
  const dato = catalogo?.[letra]

  if (dato) {
    return { uno: letra, nombre: dato.nombre, tres: dato.codigo_tres_letras }
  }
  if (letra === '*') return STOP

  return (
    AMINOACIDOS.find((aa) => aa.uno === letra) || {
      nombre: 'Aminoácido no identificado',
      tres: '—',
      uno: letra || '—',
    }
  )
}

function nombreTres(cadena, catalogo) {
  if (!cadena) return '—'
  return [...cadena].map((aa) => infoAa(aa, catalogo).tres).join('-')
}

const rango = (inicio, n) =>
  inicio && n > 0 ? Array.from({ length: n }, (_, i) => inicio - 1 + i) : []

// Notación tipo HGVS (sin normalización 3').
function notacionHgvs(fila, catalogo) {
  if (fila.grupo || !fila.cambios.length) return '—'

  const partes = fila.cambios.map(
    (c) => `${c.posicion_cds}${c.referencia}>${c.alternativa}`
  )
  const parteC =
    partes.length > 1 ? `c.[${partes.join(';')}]` : `c.${partes[0]}`

  let parteP = ''
  if (fila.aaRef.length === 1 && fila.aaAlt.length === 1) {
    const r = infoAa(fila.aaRef, catalogo).tres
    const a = infoAa(fila.aaAlt, catalogo).tres
    parteP =
      fila.aaRef === fila.aaAlt
        ? ` p.(${r}${fila.posRef}=)`
        : ` p.(${r}${fila.posRef}${a})`
  }

  return parteC + parteP
}

// Convierte las diferencias del backend en filas para la tabla.
// - Excluye los eventos (frameshift / restauración).
// - Agrupa los codones "afectados por frameshift" y "posteriores a STOP".
function construirFilas(diferencias, inicioCds) {
  const inicio = Number(inicioCds) || null

  const lista = diferencias
    .filter(
      (d) =>
        d.tipo_registro !== 'evento' && !infoConsecuencia(d.consecuencia).evento
    )
    .slice()
    .sort(
      (a, b) =>
        (a.posicion_codon_referencia ?? a.posicion_codon ?? 0) -
        (b.posicion_codon_referencia ?? b.posicion_codon ?? 0)
    )

  const rangoAdn = (posRef, n) =>
    inicio && posRef
      ? `${inicio + (posRef - 1) * 3}–${inicio + (posRef - 1 + n) * 3 - 1}`
      : '—'

  const filas = []
  let grupo = null

  const cerrarGrupo = () => {
    if (!grupo) return
    const primero = grupo.miembros[0]
    const ultimo = grupo.miembros[grupo.miembros.length - 1]
    const posRef = primero.posRef
    const posFin = ultimo.posRef
    filas.push({
      id: filas.length,
      grupo: true,
      consecuencia: grupo.consecuencia,
      count: grupo.miembros.length,
      posRef,
      posFin,
      posAlt: primero.posAlt,
      codonRef: null,
      codonAlt: null,
      aaRef: '',
      aaAlt: '',
      cambios: [],
      blosum: null,
      refIdx: grupo.miembros.map((m) => m.posRef - 1),
      altIdx: grupo.miembros
        .filter((m) => m.posAlt)
        .map((m) => m.posAlt - 1),
      posicionesAdn: rangoAdn(posRef, posFin - posRef + 1),
      d: primero.d,
    })
    grupo = null
  }

  lista.forEach((d) => {
    const posRef = d.posicion_codon_referencia ?? d.posicion_codon
    const posAlt = d.posicion_codon_muestra ?? null
    const info = infoConsecuencia(d.consecuencia)

    if (info.agrupable) {
      if (grupo && grupo.consecuencia === d.consecuencia) {
        grupo.miembros.push({ posRef, posAlt, d })
      } else {
        cerrarGrupo()
        grupo = {
          consecuencia: d.consecuencia,
          miembros: [{ posRef, posAlt, d }],
        }
      }
      return
    }

    cerrarGrupo()

    const aaRef = d.aminoacido_referencia ?? d.aminoacidos_referencia ?? ''
    const aaAlt = d.aminoacido_alternativo ?? d.aminoacidos_alternativos ?? ''
    const cambios = Array.isArray(d.cambios_nucleotidos)
      ? d.cambios_nucleotidos
      : []

    let posicionesAdn = '—'
    if (cambios.length) {
      posicionesAdn = cambios.map((c) => c.posicion).join(', ')
    } else if (inicio && posRef) {
      posicionesAdn = aaRef
        ? rangoAdn(posRef, aaRef.length)
        : `tras ${inicio + posRef * 3 - 1}`
    }

    filas.push({
      id: filas.length,
      grupo: false,
      consecuencia: d.consecuencia,
      count: 1,
      posRef,
      posFin: posRef,
      posAlt,
      codonRef: d.codon_referencia,
      codonAlt: d.codon_alternativo,
      aaRef,
      aaAlt,
      cambios,
      blosum: d.puntuacion_blosum62,
      refIdx: rango(posRef, aaRef.length),
      altIdx: rango(posAlt, aaAlt.length),
      posicionesAdn,
      d,
    })
  })

  cerrarGrupo()
  return filas
}

function describirCambio(fila, catalogo) {
  if (fila.grupo) {
    return `${infoConsecuencia(fila.consecuencia).etiqueta} (${fila.count} codones con diferencias)`
  }
  if (fila.aaRef.length === 1 && fila.aaAlt.length === 1) {
    const r = infoAa(fila.aaRef, catalogo)
    const a = infoAa(fila.aaAlt, catalogo)
    return `${r.nombre} (${r.tres}) → ${a.nombre} (${a.tres})`
  }
  if (fila.aaRef && !fila.aaAlt) {
    return `Se pierden ${fila.aaRef.length} aminoácido(s): ${nombreTres(fila.aaRef, catalogo)}`
  }
  if (!fila.aaRef && fila.aaAlt) {
    return `Se añaden ${fila.aaAlt.length} aminoácido(s): ${nombreTres(fila.aaAlt, catalogo)}`
  }
  return `${nombreTres(fila.aaRef, catalogo)} → ${nombreTres(fila.aaAlt, catalogo)}`
}

function textoPosicionProteina(fila) {
  if (fila.grupo) return `${fila.posRef}–${fila.posFin}`
  return fila.posRef ?? '—'
}

function descargarCsv(filas, catalogo) {
  const encabezado = [
    'pos_adn',
    'codon_ref',
    'codon_alt',
    'pos_proteina',
    'aa_ref',
    'aa_alt',
    'consecuencia',
    'blosum62',
    'notacion',
  ]

  const cuerpo = filas.map((f) =>
    [
      f.posicionesAdn,
      f.codonRef,
      f.codonAlt,
      textoPosicionProteina(f),
      nombreTres(f.aaRef, catalogo),
      nombreTres(f.aaAlt, catalogo),
      infoConsecuencia(f.consecuencia).etiqueta,
      f.blosum,
      notacionHgvs(f, catalogo),
    ]
      .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
      .join(',')
  )

  const contenido = '\uFEFF' + [encabezado.join(','), ...cuerpo].join('\n')
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const enlace = Object.assign(document.createElement('a'), {
    href: url,
    download: 'variantes.csv',
  })
  enlace.click()
  URL.revokeObjectURL(url)
}

// ==========================================================
// SECUENCIA PROTEICA (bloques de 10, líneas de 50, numerada)
// ==========================================================

function SecuenciaProteica({
  titulo,
  secuencia,
  posiciones,
  seleccionadas,
  color,
  catalogo,
}) {
  if (!secuencia) {
    return (
      <div className="border rounded-3 p-3 h-100">
        <strong>{titulo}</strong>
        <p className="text-secondary mb-0 mt-2">Secuencia no disponible.</p>
      </div>
    )
  }

  const lineas = []
  for (let i = 0; i < secuencia.length; i += AMINOACIDOS_POR_LINEA) {
    lineas.push(i)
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
          fontSize: '0.92rem',
          lineHeight: 2,
          overflowX: 'auto',
        }}
      >
        {lineas.map((inicioLinea) => {
          const trozo = secuencia.slice(
            inicioLinea,
            inicioLinea + AMINOACIDOS_POR_LINEA
          )
          const bloques = []
          for (let b = 0; b < trozo.length; b += 10) {
            bloques.push(b)
          }

          return (
            <div
              key={inicioLinea}
              className="d-flex align-items-baseline gap-2 text-nowrap"
            >
              <span
                className="text-secondary small text-end"
                style={{ minWidth: '3.2em' }}
              >
                {inicioLinea + 1}
              </span>

              <span>
                {bloques.map((b) => (
                  <span key={b} className="me-2">
                    {[...trozo.slice(b, b + 10)].map((aa, k) => {
                      const indice = inicioLinea + b + k
                      const resaltado = posiciones.has(indice)
                      const elegido = seleccionadas.has(indice)

                      return (
                        <span
                          key={indice}
                          title={`Posición ${indice + 1}: ${infoAa(aa, catalogo).nombre}`}
                          aria-label={`${aa}, posición ${indice + 1}${resaltado ? ', diferencia' : ''}`}
                          style={{
                            display: 'inline-block',
                            minWidth: '1.15em',
                            textAlign: 'center',
                            borderRadius: 4,
                            fontWeight: resaltado ? 800 : 500,
                            textDecoration: resaltado ? 'underline' : 'none',
                            backgroundColor: resaltado ? color : 'transparent',
                            color: resaltado ? '#ffffff' : '#263238',
                            outline: elegido
                              ? '2px solid #000000'
                              : resaltado
                                ? '1px solid rgba(0,0,0,0.12)'
                                : 'none',
                          }}
                        >
                          {aa}
                        </span>
                      )
                    })}
                  </span>
                ))}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ==========================================================
// ALINEAMIENTO EN BLOQUES (ADN o proteína)
// ==========================================================

function AlineamientoBloques({
  referencia,
  muestra,
  marcas,
  ancho = COLUMNAS_ALINEAMIENTO,
}) {
  const ref = String(referencia || '')
  const alt = String(muestra || '')
  const longitud = Math.min(ref.length, alt.length)

  const lineaMarcas =
    marcas ||
    Array.from({ length: longitud }, (_, i) =>
      ref[i] === alt[i] && ref[i] !== '-' ? '|' : ' '
    ).join('')

  // Posición acumulada (sin contar guiones) al inicio de cada columna.
  const acumRef = [0]
  const acumAlt = [0]
  for (let i = 0; i < longitud; i += 1) {
    acumRef.push(acumRef[i] + (ref[i] !== '-' ? 1 : 0))
    acumAlt.push(acumAlt[i] + (alt[i] !== '-' ? 1 : 0))
  }

  const bloques = []
  for (let i = 0; i < longitud; i += ancho) {
    bloques.push(i)
  }

  const num = (n) => String(n).padStart(6, ' ')

  return (
    <div style={{ overflowX: 'auto' }}>
      {bloques.map((i) => {
        const fin = Math.min(i + ancho, longitud)
        return (
          <pre
            key={i}
            className="mb-3"
            style={{ fontSize: '0.82rem', lineHeight: 1.35 }}
          >
            {`Ref   ${num(acumRef[i] + 1)}  ${ref.slice(i, fin)}  ${acumRef[fin]}\n`}
            {`      ${' '.repeat(6)}  ${lineaMarcas.slice(i, fin)}\n`}
            {`Mue   ${num(acumAlt[i] + 1)}  ${alt.slice(i, fin)}  ${acumAlt[fin]}`}
          </pre>
        )
      })}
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
          style={{ width: 48, height: 48, fontSize: 23, flexShrink: 0 }}
        >
          {detalle.codigo_una_letra || '—'}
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
// TABLA DE CÓDIGOS DE AMINOÁCIDOS
// ==========================================================

function TablaAminoacidos({ catalogo }) {
  const filas = AMINOACIDOS.map((aa) => ({
    ...aa,
    nombre: catalogo?.[aa.uno]?.nombre ?? aa.nombre,
  }))

  return (
    <Accordion className="mt-3">
      <Accordion.Item eventKey="aminoacidos">
        <Accordion.Header>
          Consultar tabla de códigos de aminoácidos
        </Accordion.Header>

        <Accordion.Body>
          <p className="small text-secondary">
            La secuencia proteica utiliza códigos de una letra. Consulta aquí
            su equivalencia con el nombre completo.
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
                {filas.map((aa) => (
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
                    <code>Ter (STOP)</code>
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
    return <Badge bg={datos ? 'success' : 'secondary'}>{datos ? 'Sí' : 'No'}</Badge>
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
// RESUMEN DE CONSECUENCIAS MOLECULARES
// ==========================================================

function ResumenConsecuencias({ conteo }) {
  const items = Object.entries(conteo).filter(([, n]) => Number(n) > 0)

  if (items.length === 0) {
    return (
      <Alert variant="secondary" className="mb-0">
        No se registraron consecuencias moleculares para este análisis.
      </Alert>
    )
  }

  const totalCodones = items
    .filter(([t]) => !infoConsecuencia(t).evento)
    .reduce((suma, [, n]) => suma + Number(n), 0)

  const alteran = items
    .filter(([t]) => infoConsecuencia(t).cambiaProteina)
    .reduce((suma, [, n]) => suma + Number(n), 0)

  return (
    <>
      <p className="small text-secondary">
        {totalCodones} codón(es) con diferencias; {alteran} alteran la
        secuencia de aminoácidos. El conteo es por codón, no por nucleótido:
        varias sustituciones dentro de un mismo codón cuentan una vez.
      </p>

      <Row className="g-3">
        {items.map(([tipo, n]) => {
          const c = infoConsecuencia(tipo)

          return (
            <Col xs={12} sm={6} lg={4} key={tipo}>
              <div
                className={`border rounded-3 p-3 h-100 border-start border-4 border-${c.color}`}
              >
                <div className="d-flex justify-content-between align-items-center gap-2">
                  <span className="fw-semibold">{c.etiqueta}</span>
                  <Badge bg={c.color} className="fs-5">
                    {n}
                  </Badge>
                </div>
                <small className="text-secondary">{c.texto}</small>
              </div>
            </Col>
          )
        })}
      </Row>
    </>
  )
}

// ==========================================================
// CODÓN CON LA BASE CAMBIADA RESALTADA
// ==========================================================

function CodonCambio({ codonRef, codonAlt }) {
  if (!codonRef && !codonAlt) return <span>—</span>

  const comparables =
    codonRef && codonAlt && codonRef.length === codonAlt.length

  const resaltar = (cadena, otra) =>
    [...(cadena || '—')].map((base, i) => (
      <span
        key={i}
        className={otra && base !== otra[i] ? 'fw-bold text-danger' : ''}
      >
        {base}
      </span>
    ))

  return (
    <code className="text-break">
      {resaltar(codonRef, comparables ? codonAlt : null)} →{' '}
      {resaltar(codonAlt, comparables ? codonRef : null)}
    </code>
  )
}

// ==========================================================
// TABLA DE LOCALIZACIÓN DE VARIANTES
// ==========================================================

function TablaLocalizacion({ filas, seleccion, onSeleccionar, catalogo }) {
  const [soloProteina, setSoloProteina] = useState(false)

  const visibles = soloProteina
    ? filas.filter((f) => infoConsecuencia(f.consecuencia).cambiaProteina)
    : filas

  return (
    <>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
        <Form.Check
          type="switch"
          id="solo-proteina"
          label="Mostrar solo los cambios que alteran la proteína"
          checked={soloProteina}
          onChange={(e) => setSoloProteina(e.target.checked)}
        />

        <Button
          size="sm"
          variant="outline-secondary"
          onClick={() => descargarCsv(visibles, catalogo)}
          disabled={visibles.length === 0}
        >
          <i className="fas fa-download me-2"></i>
          Descargar CSV
        </Button>
      </div>

      <div className="table-responsive">
        <Table bordered hover size="sm" className="align-middle">
          <thead className="table-light">
            <tr>
              <th>Posición ADN</th>
              <th>Cambio de codón</th>
              <th>Posición proteína</th>
              <th>Cambio de aminoácido</th>
              <th>Consecuencia</th>
              <th>BLOSUM62</th>
              <th>Notación</th>
            </tr>
          </thead>

          <tbody>
            {visibles.map((f) => {
              const c = infoConsecuencia(f.consecuencia)
              const sinCambio =
                !f.grupo &&
                f.aaRef.length === 1 &&
                f.aaRef === f.aaAlt

              return (
                <tr
                  key={f.id}
                  onClick={() => onSeleccionar(seleccion === f.id ? null : f.id)}
                  className={seleccion === f.id ? 'table-active' : ''}
                  style={{ cursor: 'pointer' }}
                >
                  <td>{f.posicionesAdn}</td>

                  <td>
                    {f.grupo ? (
                      <span>{f.count} codones</span>
                    ) : (
                      <CodonCambio codonRef={f.codonRef} codonAlt={f.codonAlt} />
                    )}
                  </td>

                  <td>{textoPosicionProteina(f)}</td>

                  <td>
                    {f.grupo
                      ? '—'
                      : sinCambio
                        ? `${nombreTres(f.aaRef, catalogo)} = ${nombreTres(f.aaAlt, catalogo)}`
                        : `${nombreTres(f.aaRef, catalogo)} → ${nombreTres(f.aaAlt, catalogo)}`}
                  </td>

                  <td>
                    <Badge bg={c.color}>{c.etiqueta}</Badge>
                  </td>

                  <td>{f.blosum ?? '—'}</td>

                  <td>
                    <small>
                      <code>{notacionHgvs(f, catalogo)}</code>
                    </small>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      </div>

      <small className="text-secondary d-block">
        <strong>Posición ADN:</strong> coordenada (1-based) en la secuencia de
        referencia; «tras N» indica una inserción después de esa base.{' '}
        <strong>Posición proteína:</strong> número de codón traducido.{' '}
        <strong>BLOSUM62:</strong> valores bajos o negativos indican
        sustituciones menos frecuentes en la evolución. La notación es de
        tipo HGVS (<code>c.</code> desde el inicio de la CDS), sin
        normalización 3′. Haz clic en una fila para ver su detalle y
        localizarla en las secuencias.
      </small>
    </>
  )
}

// ==========================================================
// DETALLE DEL CAMBIO SELECCIONADO
// ==========================================================

function DetalleCambio({ fila, catalogo }) {
  if (!fila) return null

  const d = fila.d || {}
  const c = infoConsecuencia(fila.consecuencia)
  const detalleRef =
    d.detalle_aminoacido_referencia ??
    (fila.aaRef.length === 1 ? catalogo?.[fila.aaRef] : null)
  const detalleAlt =
    d.detalle_aminoacido_alternativo ??
    (fila.aaAlt.length === 1 ? catalogo?.[fila.aaAlt] : null)

  return (
    <Card className="border mt-3">
      <Card.Body>
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
          <div>
            <h6 className="fw-bold mb-1">
              Detalle del cambio en {fila.grupo ? 'los codones' : 'el codón'}{' '}
              {textoPosicionProteina(fila)}
            </h6>
            <span className="small text-secondary">
              {describirCambio(fila, catalogo)}
            </span>
          </div>

          <Badge bg={c.color} className="px-3 py-2">
            {c.etiqueta}
          </Badge>
        </div>

        {!fila.grupo && (
          <Row className="g-3">
            <Col md={6}>
              <div className="bg-light rounded-3 p-3 h-100">
                <small className="text-secondary d-block">
                  Codón de referencia
                </small>
                <code className="fs-5 text-break">{fila.codonRef || '—'}</code>
                <div className="fw-semibold mt-1">
                  {fila.aaRef.length === 1
                    ? infoAa(fila.aaRef, catalogo).nombre
                    : nombreTres(fila.aaRef, catalogo)}
                </div>
              </div>
            </Col>

            <Col md={6}>
              <div className="bg-light rounded-3 p-3 h-100">
                <small className="text-secondary d-block">
                  Codón en la muestra
                </small>
                <code className="fs-5 text-break">{fila.codonAlt || '—'}</code>
                <div className="fw-semibold mt-1">
                  {fila.aaAlt.length === 1
                    ? infoAa(fila.aaAlt, catalogo).nombre
                    : nombreTres(fila.aaAlt, catalogo)}
                </div>
              </div>
            </Col>
          </Row>
        )}

        {(d.interpretacion || d.descripcion) && (
          <div className="border rounded-3 p-3 mt-3">
            <strong className="d-block mb-1">Interpretación</strong>
            <span className="text-secondary">
              {d.interpretacion || d.descripcion}
            </span>
          </div>
        )}

        {(detalleRef || detalleAlt) && (
          <Accordion className="mt-3">
            <Accordion.Item eventKey="propiedades">
              <Accordion.Header>
                Consultar propiedades fisicoquímicas
              </Accordion.Header>

              <Accordion.Body>
                <Row className="g-3">
                  <Col md={6}>
                    <DetalleAminoacido
                      titulo="Aminoácido de referencia"
                      detalle={detalleRef}
                    />
                  </Col>

                  <Col md={6}>
                    <DetalleAminoacido
                      titulo="Aminoácido en la muestra"
                      detalle={detalleAlt}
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
}

// ==========================================================
// COMPONENTE PRINCIPAL
// ==========================================================

export default function Analisis() {
  const location = useLocation()
  const navigate = useNavigate()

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
  const [seleccion, setSeleccion] = useState(null)

  // Datos de la referencia recibida desde el Explorador genómico.
  const [origenReferencia, setOrigenReferencia] = useState(null)

  const resultadosRef = useRef(null)

  const longitudReferencia = contarNucleotidos(secuenciaReferencia)
  const longitudMuestra = contarNucleotidos(secuenciaMuestra)

  const excedeLimite =
    longitudReferencia > LONGITUD_MAXIMA || longitudMuestra > LONGITUD_MAXIMA

  // --------------------------------------------------------
  // REFERENCIA RECIBIDA DESDE EL EXPLORADOR (NCBI)
  // --------------------------------------------------------

  useEffect(() => {
    const estado = location.state

    if (!estado?.referencia) return

    setSecuenciaReferencia(estado.referencia)
    setResultado(null)
    setError('')
    setSeleccion(null)

    if (estado.cds) {
      setTipoAnalisis('avanzado')
      setMetodoCds('manual')
      setInicioCds(String(estado.cds.inicio))
      setFinCds(String(estado.cds.fin))
      setMarcoLectura(String(estado.cds.marco))
    }

    setOrigenReferencia({
      nombre: estado.origen,
      recortada: Boolean(estado.recortada),
      cdsCompuesta: Boolean(estado.cdsCompuesta),
      conCds: Boolean(estado.cds),
    })

    // Limpia el estado de navegación para no reaplicarlo al recargar.
    navigate(location.pathname, { replace: true, state: null })
  }, [location.state]) // eslint-disable-line react-hooks/exhaustive-deps

  // --------------------------------------------------------
  // EJECUTAR ANÁLISIS
  // --------------------------------------------------------

  const ejecutarAnalisis = async (event) => {
    event.preventDefault()

    setError('')
    setResultado(null)
    setSeleccion(null)

    if (!secuenciaReferencia.trim() || !secuenciaMuestra.trim()) {
      setError('Debes ingresar las dos secuencias para continuar.')
      return
    }

    if (excedeLimite) {
      setError(
        `Cada secuencia puede tener como máximo ${LONGITUD_MAXIMA} nucleótidos.`
      )
      return
    }

    const opciones = { tipo_analisis: tipoAnalisis }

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
          setError(
            'La coordenada final del CDS supera la longitud de la secuencia de referencia.'
          )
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
    setSeleccion(null)
    setOrigenReferencia(null)
    setInicioCds('1')
    setFinCds('')
    setMarcoLectura('1')
  }

  // Desplaza la vista hacia los resultados al terminar el análisis.
  useEffect(() => {
    if (resultado && resultadosRef.current) {
      resultadosRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [resultado])

  // --------------------------------------------------------
  // DATOS DEL RESULTADO (siempre según el resultado, no el formulario)
  // --------------------------------------------------------

  const variantes = Array.isArray(resultado?.variantes) ? resultado.variantes : []
  const resumen =
    resultado?.resumen && typeof resultado.resumen === 'object'
      ? resultado.resumen
      : {}
  const alineamiento = resultado?.alineamiento || {}

  const mostrarAvanzado = resultado?.tipo_analisis === 'avanzado'
  const avanzado = mostrarAvanzado ? resultado?.analisis_avanzado ?? null : null

  const proteinas = avanzado?.proteinas ?? {}
  const catalogo = proteinas.catalogo_aminoacidos
  const coordenadasCds = avanzado?.coordenadas_cds_referencia ?? {}
  const analisisMarco = avanzado?.analisis_marco_lectura ?? null
  const conteo =
    avanzado?.resumen_consecuencias &&
    typeof avanzado.resumen_consecuencias === 'object'
      ? avanzado.resumen_consecuencias
      : {}

  const diferencias = useMemo(
    () => (Array.isArray(proteinas.diferencias) ? proteinas.diferencias : []),
    [proteinas.diferencias]
  )

  const eventos = useMemo(
    () => diferencias.filter((d) => d.tipo_registro === 'evento'),
    [diferencias]
  )

  const filas = useMemo(
    () => construirFilas(diferencias, coordenadasCds.inicio),
    [diferencias, coordenadasCds.inicio]
  )

  const filasProteina = filas.filter(
    (f) => infoConsecuencia(f.consecuencia).cambiaProteina
  )
  const sinonimas = filas.filter((f) => f.consecuencia === 'sinonima')

  const proteinaReferencia = String(proteinas.proteina_referencia || '')
  const proteinaMuestra = String(proteinas.proteina_muestra || '')
  const haySecuenciasProteicas =
    Boolean(proteinaReferencia) && Boolean(proteinaMuestra)

  const hayCambioProteico =
    typeof proteinas.hay_cambio_en_secuencia_proteica === 'boolean'
      ? proteinas.hay_cambio_en_secuencia_proteica
      : haySecuenciasProteicas
        ? proteinaReferencia !== proteinaMuestra
        : null

  const variantesEnCds = Array.isArray(avanzado?.variantes_en_cds)
    ? avanzado.variantes_en_cds.length
    : 0

  // Residuos a resaltar: solo los que cambian la proteína
  // (las sinónimas no alteran la secuencia de aminoácidos).
  const { posicionesRef, posicionesAlt } = useMemo(() => {
    const ref = new Set()
    const alt = new Set()

    filas.forEach((f) => {
      if (!infoConsecuencia(f.consecuencia).cambiaProteina) return
      f.refIdx.forEach((i) => ref.add(i))
      f.altIdx.forEach((i) => alt.add(i))
    })

    return { posicionesRef: ref, posicionesAlt: alt }
  }, [filas])

  const filaSeleccionada = filas.find((f) => f.id === seleccion) ?? null
  const seleccionRef = new Set(filaSeleccionada?.refIdx ?? [])
  const seleccionAlt = new Set(filaSeleccionada?.altIdx ?? [])

  const advertenciasAvanzadas = [...new Set(normalizarLista(avanzado?.advertencias))]

  // Identidad
  const identidad = Number(resultado?.identidad_porcentual ?? 0)
  const identidadVisual = Math.min(100, Math.max(0, identidad))
  const identidadGlobal = resultado?.identidad_global_porcentual

  const codonesAfectados = Number(conteo.afectado_por_frameshift ?? 0)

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
              Introduce una secuencia de referencia y una secuencia
              experimental. Puedes pegar directamente el formato FASTA de NCBI
              (un solo registro por secuencia).
            </p>

            <small>
              Este módulo compara las secuencias que ingreses. No realiza
              búsquedas externas en NCBI. Máximo {LONGITUD_MAXIMA} nucleótidos
              por secuencia.
            </small>
          </div>
        </div>
      </Alert>

      {/* REFERENCIA RECIBIDA DESDE EL EXPLORADOR */}

      {origenReferencia && (
        <Alert
          variant="success"
          className="shadow-sm small"
          dismissible
          onClose={() => setOrigenReferencia(null)}
        >
          <strong>Referencia cargada desde {origenReferencia.nombre}</strong>{' '}
          (Explorador genómico).{' '}
          {origenReferencia.conCds &&
            'La CDS se configuró automáticamente en modo manual con las coordenadas de la anotación RefSeq. '}
          Pega ahora tu secuencia experimental.
          {origenReferencia.recortada && (
            <div className="mt-1">
              La referencia está recortada a la CDS con margen: tu secuencia
              experimental debe cubrir la misma región.
            </div>
          )}
          {origenReferencia.cdsCompuesta && (
            <div className="mt-1 text-danger">
              Esta CDS está dividida en varios tramos y el modo manual no la
              representa bien. Revisa los resultados con cuidado.
            </div>
          )}
        </Alert>
      )}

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
                    <small
                      className={`fw-semibold ${longitudReferencia > LONGITUD_MAXIMA ? 'text-danger' : ''}`}
                    >
                      {longitudReferencia} / {LONGITUD_MAXIMA} nt
                    </small>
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
                    <small
                      className={`fw-semibold ${longitudMuestra > LONGITUD_MAXIMA ? 'text-danger' : ''}`}
                    >
                      {longitudMuestra} / {LONGITUD_MAXIMA} nt
                    </small>
                  </div>
                </Form.Group>
              </Col>
            </Row>

            {excedeLimite && (
              <Alert variant="warning" className="mt-3 mb-0 small">
                Una de las secuencias supera el máximo de {LONGITUD_MAXIMA}{' '}
                nucleótidos. Redúcela para poder ejecutar el análisis.
              </Alert>
            )}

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
                      Incluye CDS, traducción proteica y consecuencias
                      moleculares.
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
                      El CDS corresponde a la región codificante que será
                      traducida.
                    </Form.Text>
                  </Form.Group>

                  {metodoCds === 'primer_atg' && (
                    <Alert variant="info" className="mb-0 small">
                      El sistema buscará el primer codón ATG en la secuencia de
                      referencia y traducirá hasta el primer STOP en marco. Esta
                      aproximación debe revisarse según el transcrito
                      utilizado.
                    </Alert>
                  )}

                  {metodoCds === 'manual' && (
                    <>
                      <Alert variant="warning" className="small">
                        Introduce las coordenadas del CDS tomando como
                        referencia la primera base de la secuencia ingresada.
                        Las posiciones son inclusivas y comienzan en 1. El
                        marco de lectura desplaza el primer codón respecto al
                        inicio indicado (marco +1: sin desplazamiento).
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
                  excedeLimite ||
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
        <div id="resultados-analisis" ref={resultadosRef}>
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <div>
              <h4 className="fw-bold mb-1" style={{ color: '#0b1b4d' }}>
                <i className="fas fa-chart-bar me-2"></i>
                Resultados del análisis
              </h4>

              <small className="text-secondary">
                Tipo de análisis:{' '}
                {resultado.tipo_analisis === 'basico' ? 'Básico' : 'Avanzado'}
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
                    <small className="text-secondary">
                      Identidad en posiciones alineadas
                    </small>
                    <h3 className="fw-bold mb-2 mt-1">
                      {resultado.identidad_porcentual ?? 0}%
                    </h3>
                    <ProgressBar
                      now={identidadVisual}
                      variant="info"
                      style={{ height: 6 }}
                    />
                    <small className="text-secondary d-block mt-2">
                      Se calcula solo sobre posiciones sin hueco (gap); por eso
                      puede ser 100 % aunque existan inserciones o deleciones.
                      {identidadGlobal !== undefined &&
                        ` Identidad contando los huecos: ${identidadGlobal}%.`}
                    </small>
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

          {/* TABLA DE VARIANTES DE ADN */}

          <Card className="border-0 shadow-sm mb-4">
            <Card.Body className="p-3 p-lg-4">
              <h5 className="fw-bold mb-3">
                <i className="fas fa-list-ul text-primary me-2"></i>
                Variantes identificadas (ADN)
              </h5>

              {variantes.length === 0 ? (
                <Alert variant="success" className="mb-0">
                  No se detectaron diferencias entre las secuencias comparadas.
                </Alert>
              ) : (
                <>
                  <div className="table-responsive">
                    <Table bordered hover className="align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th>Tipo</th>
                          <th>Posición en referencia</th>
                          <th>Posición final</th>
                          <th>Posición en muestra</th>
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
                            <td>{textoPosicionInicial(variante)}</td>
                            <td>
                              {variante.tipo === 'insercion'
                                ? '—'
                                : (variante.posicion_fin ?? '—')}
                            </td>
                            <td>{variante.posicion_muestra ?? '—'}</td>
                            <td>
                              <code>{variante.referencia || '—'}</code>
                            </td>
                            <td>
                              <code>{variante.alternativa || '—'}</code>
                            </td>
                            <td>{variante.longitud ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>

                  <small className="text-secondary d-block mt-2">
                    Las variantes no se normalizan (alineación a la izquierda o
                    regla 3′ de HGVS): en regiones repetitivas la posición
                    puede tener varias ubicaciones equivalentes.
                  </small>
                </>
              )}
            </Card.Body>
          </Card>

          {/* ======================================================
              ANÁLISIS AVANZADO
          ====================================================== */}

          {mostrarAvanzado && (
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
                        Comparación de la traducción de la CDS de referencia y
                        de la muestra. No todas las variantes de ADN producen
                        cambios visibles en la proteína.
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
                      {/* DATOS CLAVE DE LA CDS */}

                      <div className="bg-light rounded-3 p-3 mb-3">
                        <Row className="g-3 small">
                          <Col sm={6} lg={3}>
                            <span className="text-secondary d-block">CDS (referencia)</span>
                            <strong>
                              {coordenadasCds.inicio ?? '—'}–{coordenadasCds.fin ?? '—'}
                            </strong>
                          </Col>
                          <Col sm={6} lg={3}>
                            <span className="text-secondary d-block">Marco de lectura</span>
                            <strong>
                              +{coordenadasCds.marco_lectura ?? avanzado.marco_lectura ?? '—'}
                            </strong>
                          </Col>
                          <Col sm={6} lg={3}>
                            <span className="text-secondary d-block">Método</span>
                            <strong>{formatearNombre(avanzado.metodo_cds)}</strong>
                          </Col>
                          <Col sm={6} lg={3}>
                            <span className="text-secondary d-block">Longitud proteica</span>
                            <strong>
                              {proteinas.longitud_proteina_referencia ?? '—'} aa (ref.) /{' '}
                              {proteinas.longitud_proteina_muestra ?? '—'} aa (muestra)
                            </strong>
                          </Col>
                        </Row>
                      </div>

                      {/* ADVERTENCIAS VISIBLES */}

                      {advertenciasAvanzadas.length > 0 && (
                        <Alert variant="warning" className="small">
                          <strong>
                            <i className="fas fa-exclamation-triangle me-2"></i>
                            Advertencias del análisis
                          </strong>
                          <ul className="mb-0 mt-2">
                            {advertenciasAvanzadas.map((a, i) => (
                              <li key={i}>{a}</li>
                            ))}
                          </ul>
                        </Alert>
                      )}

                      {/* 1. RESUMEN DE CONSECUENCIAS */}

                      <div className="mb-4">
                        <h5 className="fw-bold mb-3">
                          Resumen de consecuencias moleculares
                        </h5>
                        <ResumenConsecuencias conteo={conteo} />
                      </div>

                      {/* ALTERACIÓN DEL MARCO DE LECTURA */}

                      {(eventos.length > 0 || codonesAfectados > 0) && (
                        <Card className="border-danger mb-4">
                          <Card.Body>
                            <h6 className="fw-bold text-danger mb-3">
                              <i className="fas fa-random me-2"></i>
                              Alteración del marco de lectura
                            </h6>

                            <div className="d-flex flex-column gap-2">
                              {eventos.map((e, i) => {
                                const c = infoConsecuencia(e.consecuencia)

                                return (
                                  <div
                                    key={i}
                                    className="border rounded-3 p-3 d-flex flex-column gap-1"
                                  >
                                    <div className="d-flex flex-wrap align-items-center gap-2">
                                      <Badge bg={c.color}>{c.etiqueta}</Badge>
                                      <span className="small">
                                        {obtenerNombreVariante(e.tipo_variante)} de{' '}
                                        <strong>{e.longitud}</strong> nt · nucleótido{' '}
                                        {e.posicion_nucleotido_cds} de la CDS · codón{' '}
                                        {e.posicion_codon}
                                      </span>
                                    </div>
                                    <small className="text-secondary">
                                      {e.descripcion}
                                    </small>
                                  </div>
                                )
                              })}
                            </div>

                            {codonesAfectados > 0 && (
                              <p className="small text-secondary mt-3 mb-0">
                                {codonesAfectados} codón(es) con diferencias
                                quedan dentro de una región con el marco
                                desplazado; se agrupan en la tabla de
                                localización y no se clasifican como missense
                                independientes.
                              </p>
                            )}
                          </Card.Body>
                        </Card>
                      )}

                      {/* 2. LOCALIZACIÓN Y DETALLE */}

                      <div className="mb-4">
                        <h5 className="fw-bold mb-3">
                          Localización y detalle de las variantes
                        </h5>

                        {filas.length > 0 ? (
                          <>
                            <TablaLocalizacion
                              filas={filas}
                              seleccion={seleccion}
                              onSeleccionar={setSeleccion}
                              catalogo={catalogo}
                            />
                            <DetalleCambio fila={filaSeleccionada} catalogo={catalogo} />
                          </>
                        ) : variantesEnCds === 0 ? (
                          <Alert variant="secondary" className="mb-0">
                            Ninguna de las variantes de ADN cae dentro de la
                            región codificante (CDS) analizada, por lo que no
                            hay consecuencias sobre la proteína.
                          </Alert>
                        ) : (
                          <Alert variant="success" className="mb-0">
                            Hay {variantesEnCds} variante(s) de ADN dentro de la
                            CDS, pero no producen diferencias en los codones
                            analizados.
                          </Alert>
                        )}
                      </div>

                      {/* 3. SECUENCIAS DE AMINOÁCIDOS */}

                      <div className="mb-2">
                        <h5 className="fw-bold mb-2">Secuencias de aminoácidos</h5>

                        <p className="small text-secondary">
                          Los residuos resaltados (en color y subrayados)
                          indican cambios que alteran la proteína. Las
                          variantes sinónimas no aparecen resaltadas porque no
                          modifican la secuencia de aminoácidos. El número a la
                          izquierda indica la posición del primer residuo de
                          cada línea.
                        </p>

                        {haySecuenciasProteicas ? (
                          <>
                            <Row className="g-3">
                              <Col lg={6}>
                                <SecuenciaProteica
                                  titulo="Proteína de referencia"
                                  secuencia={proteinaReferencia}
                                  posiciones={posicionesRef}
                                  seleccionadas={seleccionRef}
                                  color="#6f42c1"
                                  catalogo={catalogo}
                                />
                              </Col>

                              <Col lg={6}>
                                <SecuenciaProteica
                                  titulo="Proteína de la muestra"
                                  secuencia={proteinaMuestra}
                                  posiciones={posicionesAlt}
                                  seleccionadas={seleccionAlt}
                                  color="#dc3545"
                                  catalogo={catalogo}
                                />
                              </Col>
                            </Row>

                            <div className="d-flex flex-wrap gap-3 mt-3 small">
                              <span>
                                <span
                                  className="d-inline-block rounded me-1"
                                  style={{ width: 13, height: 13, background: '#6f42c1' }}
                                ></span>
                                Diferencia en la referencia
                              </span>

                              <span>
                                <span
                                  className="d-inline-block rounded me-1"
                                  style={{ width: 13, height: 13, background: '#dc3545' }}
                                ></span>
                                Diferencia en la muestra
                              </span>

                              <span>
                                <span
                                  className="d-inline-block rounded me-1 border border-dark border-2"
                                  style={{ width: 13, height: 13 }}
                                ></span>
                                Cambio seleccionado en la tabla
                              </span>
                            </div>

                            <Alert
                              variant={hayCambioProteico ? 'warning' : 'success'}
                              className="mt-3 mb-3"
                            >
                              <strong>
                                {hayCambioProteico
                                  ? 'Se detectaron diferencias en la secuencia de aminoácidos.'
                                  : 'Las secuencias proteicas son idénticas.'}
                              </strong>
                              {!hayCambioProteico && variantesEnCds > 0 && (
                                <div className="small mt-1">
                                  Las {variantesEnCds} variante(s) de ADN
                                  dentro de la CDS no alteran la proteína.
                                </div>
                              )}
                            </Alert>

                            {filasProteina.length > 0 && (
                              <>
                                <h6 className="fw-bold">Cambios en la proteína</h6>
                                <ul className="small mb-2">
                                  {filasProteina.map((f) => (
                                    <li key={f.id}>
                                      <strong>Posición {textoPosicionProteina(f)}:</strong>{' '}
                                      {describirCambio(f, catalogo)}.
                                    </li>
                                  ))}
                                </ul>
                              </>
                            )}

                            {sinonimas.length > 0 && (
                              <p className="small text-secondary">
                                {sinonimas.length} variante(s) sinónima(s)
                                (posiciones{' '}
                                {sinonimas.map((f) => f.posRef).join(', ')}) no
                                aparecen resaltadas porque no cambian la
                                proteína.
                              </p>
                            )}

                            {proteinas.alineamiento_proteico && (
                              <Accordion className="mt-3">
                                <Accordion.Item eventKey="alineamiento-proteico">
                                  <Accordion.Header>
                                    Alineamiento de las proteínas
                                  </Accordion.Header>
                                  <Accordion.Body>
                                    <p className="small text-secondary">
                                      Alineamiento global con matriz BLOSUM62.
                                      Los guiones indican inserciones o
                                      deleciones de aminoácidos; las barras (
                                      <code>|</code>) marcan residuos idénticos.
                                    </p>
                                    <AlineamientoBloques
                                      referencia={proteinas.alineamiento_proteico.referencia}
                                      muestra={proteinas.alineamiento_proteico.muestra}
                                      marcas={proteinas.alineamiento_proteico.marcas}
                                    />
                                  </Accordion.Body>
                                </Accordion.Item>
                              </Accordion>
                            )}
                          </>
                        ) : (
                          <Alert variant="secondary">
                            No se recibieron las dos secuencias proteicas para
                            comparar.
                          </Alert>
                        )}
                      </div>

                      {/* 4. TABLA DE CÓDIGOS */}

                      <TablaAminoacidos catalogo={catalogo} />
                    </>
                  )}
                </Card.Body>
              </Card>

              {/* INFORMACIÓN TÉCNICA */}

              <Accordion className="mb-4">
                <Accordion.Item eventKey="tecnica">
                  <Accordion.Header>Información técnica del análisis</Accordion.Header>

                  <Accordion.Body>
                    {avanzado && (
                      <>
                        <Row className="g-3 mb-4">
                          <Col sm={6} md={3}>
                            <small className="text-secondary d-block">Método CDS</small>
                            <strong>
                              {formatearNombre(avanzado.metodo_cds || 'No especificado')}
                            </strong>
                          </Col>

                          <Col sm={6} md={3}>
                            <small className="text-secondary d-block">Inicio CDS</small>
                            <strong>{coordenadasCds.inicio ?? '—'}</strong>
                          </Col>

                          <Col sm={6} md={3}>
                            <small className="text-secondary d-block">Final CDS</small>
                            <strong>{coordenadasCds.fin ?? '—'}</strong>
                          </Col>

                          <Col sm={6} md={3}>
                            <small className="text-secondary d-block">Marco de lectura</small>
                            <strong>
                              {coordenadasCds.marco_lectura ?? avanzado.marco_lectura ?? '—'}
                            </strong>
                          </Col>
                        </Row>

                        <div className="mb-3">
                          <strong className="small d-block mb-1">CDS de referencia</strong>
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
                          <strong className="small d-block mb-1">CDS de la muestra</strong>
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
                          Variantes incluidas en la CDS: {variantesEnCds}
                        </div>
                      </>
                    )}

                    {analisisMarco && (
                      <>
                        <hr />
                        <h6 className="fw-bold">Análisis del marco de lectura</h6>
                        <MostrarDatos datos={analisisMarco} />
                      </>
                    )}

                    {proteinas.parametros_alineamiento_proteico && (
                      <>
                        <hr />
                        <h6 className="fw-bold">Parámetros del alineamiento proteico</h6>
                        <MostrarDatos datos={proteinas.parametros_alineamiento_proteico} />
                      </>
                    )}
                  </Accordion.Body>
                </Accordion.Item>
              </Accordion>
            </>
          )}

          {/* ALINEAMIENTO DE ADN */}

          <Accordion className="mb-4">
            <Accordion.Item eventKey="alineamiento">
              <Accordion.Header>Alineamiento de secuencias (ADN)</Accordion.Header>

              <Accordion.Body>
                <p className="text-secondary small">
                  Alineamiento global en bloques de {COLUMNAS_ALINEAMIENTO}{' '}
                  columnas, con la numeración de cada secuencia. Las barras (
                  <code>|</code>) marcan coincidencias y los guiones, huecos.
                </p>

                {alineamiento.referencia && alineamiento.muestra ? (
                  <>
                    <AlineamientoBloques
                      referencia={alineamiento.referencia}
                      muestra={alineamiento.muestra}
                    />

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

          {/* CONSIDERACIONES CIENTÍFICAS */}

          <Alert variant="secondary" className="small">
            <strong>
              <i className="fas fa-info-circle me-2"></i>
              Consideraciones científicas
            </strong>

            <p className="mb-0 mt-2">
              {resultado.advertencia ||
                'El resultado identifica diferencias entre las secuencias, pero no determina patogenicidad.'}{' '}
              La clasificación de consecuencias moleculares, la puntuación
              BLOSUM62 y la comparación de propiedades fisicoquímicas son
              descriptores orientativos: no constituyen un diagnóstico clínico
              ni predicen por sí solos la función, benignidad o patogenicidad
              de una variante.
            </p>
          </Alert>
        </div>
      )}
    </Container>
  )
}