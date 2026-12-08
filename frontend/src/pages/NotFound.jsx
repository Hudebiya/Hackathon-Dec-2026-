import { ArrowLeft, House } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import './NotFound.css'

function NotFoundContent({ dashboard = false }) {
  const { user } = useAuth()
  const navigate = useNavigate()

  return (
    <section className={`not-found-card${dashboard ? ' not-found-card-dashboard' : ''}`} aria-labelledby="not-found-title">
      <p className="not-found-code" aria-hidden="true">404</p>
      <p className="not-found-eyebrow">Page not found</p>
      <h1 id="not-found-title" className="not-found-title">This page took a wrong turn.</h1>
      <p className="not-found-copy">
        The link may be out of date, or this page may have moved. Let’s get you back on track.
      </p>
      <div className="not-found-actions">
        <button type="button" className="not-found-action not-found-action-secondary" onClick={() => navigate(-1)}>
          <ArrowLeft size={16} aria-hidden="true" />
          Go back
        </button>
        <Link className="not-found-action not-found-action-primary" to={user ? '/dashboard' : '/'}>
          <House size={16} aria-hidden="true" />
          Home
        </Link>
      </div>
    </section>
  )
}

function NotFoundPage() {
  return (
    <main className="not-found-page">
      <NotFoundContent />
    </main>
  )
}

function DashboardNotFoundPage() {
  return (
    <div className="dashboard-page not-found-dashboard-page">
      <NotFoundContent dashboard />
    </div>
  )
}

export { DashboardNotFoundPage, NotFoundPage }
