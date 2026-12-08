import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <main
        className="grid min-h-screen place-items-center px-6 text-sm text-[var(--text-muted)]"
        role="status"
      >
        Loading your account…
      </main>
    )
  }

  return user ? children : <Navigate to="/" replace />
}

export default ProtectedRoute
