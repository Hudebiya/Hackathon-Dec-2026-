import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { normalizeRole } from '../utils/roles.js'

function AdminRoute({ children }) {
  const { user } = useAuth()

  if (normalizeRole(user?.role) !== 'admin') {
    return <Navigate to="/dashboard" replace />
  }

  return children
}

export default AdminRoute
