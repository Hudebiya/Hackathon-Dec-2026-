import { ArrowRight, Compass, Search, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios.js'
import { useToast } from '../components/toast/useToast.js'
import { formatCurrency } from '../utils/roles.js'
import './Admin.css'

function Services() {
  const toast = useToast()
  const [services, setServices] = useState([])
  const [verifiedProviders, setVerifiedProviders] = useState([])
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    const params = {}
    if (category) params.category = category
    if (search.trim()) params.q = search.trim()

    Promise.all([
      api.get('/services', { params }),
      api.get('/providers/verified', { params: category ? { category } : {} }),
    ])
      .then(([servicesRes, providersRes]) => {
        if (!active) return
        setServices(servicesRes.data?.services || [])
        setVerifiedProviders(providersRes.data?.providers || [])
        setError('')
      })
      .catch((err) => {
        if (!active) return
        const message = err.response?.data?.message || 'Unable to load services.'
        setError(message)
        toast.error(message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [category, search, toast])

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Sahulat Catalog</p>
          <h2 className="admin-page-title">Services</h2>
          <p className="dashboard-muted-copy">
            Choose a verified home or health service and book a specialist at your doorstep.
          </p>
        </div>
        <span className="dashboard-period-label">
          <ShieldCheck size={14} aria-hidden="true" />
          {verifiedProviders.length} verified {verifiedProviders.length === 1 ? 'provider' : 'providers'}
        </span>
      </header>

      <section className="admin-users-panel dashboard-glass-card dashboard-enter" style={{ '--enter-index': 1 }}>
        <div className="admin-users-toolbar">
          <label className="admin-search-field">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search services</span>
            <input
              type="search"
              value={search}
              placeholder="Search plumbing, nursing, AC repair..."
              onChange={(event) => {
                setLoading(true)
                setSearch(event.target.value)
              }}
            />
          </label>
          <label className="admin-select-field">
            <span className="sr-only">Filter by category</span>
            <select
              value={category}
              onChange={(event) => {
                setLoading(true)
                setCategory(event.target.value)
              }}
            >
              <option value="">All categories</option>
              <option value="home">Home</option>
              <option value="health">Health</option>
            </select>
          </label>
          <span className="admin-total-count">
            {services.length} {services.length === 1 ? 'service' : 'services'}
          </span>
        </div>

        {error && <p className="admin-feedback admin-feedback-error" role="alert">{error}</p>}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading services">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="dashboard-stat-card dashboard-glass-card dashboard-stat-skeleton" aria-hidden="true">
                <span className="dashboard-skeleton dashboard-skeleton-icon" />
                <span className="dashboard-skeleton admin-stat-skeleton-label" />
                <span className="dashboard-skeleton admin-stat-skeleton-value" />
                <span className="dashboard-skeleton admin-stat-skeleton-note" />
              </div>
            ))}
          </div>
        ) : services.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <article
                key={service.id}
                className="dashboard-glass-card flex flex-col justify-between gap-4 p-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="dashboard-role-badge">
                      <Compass size={12} aria-hidden="true" />
                      {service.category}
                    </span>
                    <strong className="text-sm font-bold text-[var(--primary)]">
                      {formatCurrency(service.basePrice)}
                    </strong>
                  </div>
                  <h3 className="font-[var(--font-display)] text-base font-bold tracking-tight text-[var(--text)]">
                    {service.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    {service.description || 'Verified Sahulat service at your doorstep.'}
                  </p>
                </div>

                <div className="pt-1">
                  <Link
                    to={`/book/${service.id}`}
                    state={{ service }}
                    className="admin-button admin-button-primary w-full"
                  >
                    Book
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="admin-empty-state">
            <strong>No matching services</strong>
            <span>Try clearing your search or switching category filters.</span>
          </div>
        )}
      </section>
    </div>
  )
}

export default Services
