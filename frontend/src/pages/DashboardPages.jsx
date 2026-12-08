import { ArrowLeft, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'

function ComingSoonPage({ item }) {
  return (
    <section className="dashboard-placeholder dashboard-glass-card dashboard-enter" aria-labelledby="coming-soon-title">
      <span className="dashboard-placeholder-icon" aria-hidden="true">
        <Sparkles size={22} />
      </span>
      <p className="dashboard-eyebrow">{item.label}</p>
      <h2 id="coming-soon-title" className="dashboard-page-title">
        {item.label} is on its way
      </h2>
      <p className="dashboard-muted-copy">
        This space is ready for the next part of your hackathon workspace.
      </p>
      <span className="dashboard-status-pill">Coming soon</span>
    </section>
  )
}

function DashboardNotFoundPage() {
  return (
    <section className="dashboard-placeholder dashboard-glass-card dashboard-enter" aria-labelledby="not-found-title">
      <span className="dashboard-placeholder-icon" aria-hidden="true">
        <Sparkles size={22} />
      </span>
      <p className="dashboard-eyebrow">404 · Page not found</p>
      <h2 id="not-found-title" className="dashboard-page-title">
        This page isn’t in your workspace
      </h2>
      <p className="dashboard-muted-copy">
        The link may be out of date, or the page may still be taking shape.
      </p>
      <Link to="/dashboard" className="dashboard-primary-link">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to dashboard
      </Link>
    </section>
  )
}

export { ComingSoonPage, DashboardNotFoundPage }
