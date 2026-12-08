import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { normalizeRole } from '../utils/roles.js'

function RoleRoute({ allowedRoles, children }) {
  const { user } = useAuth()
  const role = normalizeRole(user?.role)

  if (!allowedRoles.includes(role)) {
    return <Navigate to="/dashboard" replace />
  }

  return children
}

export default RoleRoute
