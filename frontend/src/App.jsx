import { useEffect } from 'react'
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
} from 'react-router-dom'

import Login from './pages/Login'
import Registro from './pages/Registro'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'

import Menu from './pages/Menu'
import Analisis from './pages/Analisis'
import Riesgo from './pages/Riesgo'
import Ncbi from './pages/Ncbi'

// Redirige al login cuando api.js detecta que la sesión expiró.
function EscuchaSesionExpirada() {
  const navigate = useNavigate()

  useEffect(() => {
    const alExpirar = () => navigate('/login', { replace: true })

    window.addEventListener('sesion-expirada', alExpirar)
    return () => window.removeEventListener('sesion-expirada', alExpirar)
  }, [navigate])

  return null
}

function App() {
  return (
    <BrowserRouter>
      <EscuchaSesionExpirada />

      <Routes>
        {/* Rutas públicas */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/registro" element={<Registro />} />

        {/* Rutas protegidas */}
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/menu" element={<Menu />} />
            <Route path="/analisis" element={<Analisis />} />
            <Route path="/riesgo" element={<Riesgo />} />
            <Route path="/ncbi" element={<Ncbi />} />
          </Route>
        </Route>

        {/* Ruta no encontrada */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App