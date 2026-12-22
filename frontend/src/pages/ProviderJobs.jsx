import { ArrowRight, Briefcase, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios.js'
import BookingChatPanel from '../components/BookingChatPanel.jsx'
import { useToast } from '../components/toast/useToast.js'
import { useAuth } from '../context/useAuth.js'
import { useSocket } from '../context/useSocket.js'
import { formatCurrency, formatDateTime, getStatusToneStyle } from '../utils/roles.js'
import './Admin.css'

const NEXT_PROVIDER_STATUS = Object.freeze({
  'Requested': 'Accepted',
  'Accepted': 'On the way',
  'On the way': 'In Progress',
  'In Progress': 'Completed',
})

const ACTION_LABEL = Object.freeze({
  'Accepted': 'Accept',
  'On the way': 'On the way',
  'In Progress': 'In Progress',
  'Completed': 'Completed',
})

function getEntityId(value) {
  if (!value) return ''
  if (typeof value !== 'object') return String(value)
  return String(value.id || value._id || value.user?.id || value.user?._id || '')
}

function ProviderJobs() {
  const { user } = useAuth()
  const toast = useToast()
  const { lastBookingEvent, lastStatusEvent } = useSocket()
  const [profile, setProfile] = useState(null)
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  const loadJobs = useCallback(async () => {
    try {
      const [meRes, bookingsRes] = await Promise.all([
        api.get('/providers/me'),
        api.get('/bookings', { params: { limit: 50 } }),
      ])
      setProfile(meRes.data?.provider || null)
      setBookings(bookingsRes.data?.bookings || [])
      setError('')
    } catch (err) {
      const message = err.response?.data?.message || 'Unable to load provider jobs.'
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    let active = true
    Promise.all([
      api.get('/providers/me'),
      api.get('/bookings', { params: { limit: 50 } }),
    ])
      .then(([meRes, bookingsRes]) => {
        if (!active) return
        setProfile(meRes.data?.provider || null)
        setBookings(bookingsRes.data?.bookings || [])
        setError('')
      })
      .catch((err) => {
        if (!active) return
        const message = err.response?.data?.message || 'Unable to load provider jobs.'
        setError(message)
        toast.error(message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [refresh, lastBookingEvent, lastStatusEvent, toast])

  const handleAdvanceStatus = async (booking) => {
    const nextStatus = NEXT_PROVIDER_STATUS[booking.status]
    if (!nextStatus || busyId) return

    setBusyId(booking.id)
    try {
      await api.patch(`/bookings/${booking.id}/status`, { status: nextStatus })
      toast.success(`${booking.trackingNumber} updated to ${nextStatus}.`)
      await loadJobs()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update job status.')
    } finally {
      setBusyId('')
    }
  }

  const isVerified = profile?.status === 'verified'
  const currentProviderId = getEntityId(user) || getEntityId(profile?.user)
  const openRequests = bookings.filter((booking) => booking.status === 'Requested' && !booking.provider)
  const myJobs = bookings.filter((b) => {
    const providerId = getEntityId(b.provider)
    return providerId && currentProviderId && providerId === currentProviderId
  })

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Provider Workspace</p>
          <h2 className="admin-page-title">Jobs</h2>
          <p className="dashboard-muted-copy">
            Accept matching open requests in your areas and advance active visits step by step.
          </p>
        </div>
        <button
          type="button"
          className="admin-button admin-button-secondary"
          onClick={() => {
            setLoading(true)
            setRefresh((value) => value + 1)
          }}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Refresh
        </button>
      </header>

      {!loading && !isVerified && (
        <div className="admin-feedback admin-feedback-error" role="alert">
          <span className="flex items-center gap-2">
            <ShieldAlert size={16} aria-hidden="true" />
            {profile
              ? `Your provider status is "${profile.status}". Only verified providers can see and accept open requests.`
              : 'You have not applied for verification yet.'}
          </span>
          <Link to="/provider/apply" className="admin-text-button">Go to Apply / Status</Link>
        </div>
      )}

      {error && <p className="admin-feedback admin-feedback-error" role="alert">{error}</p>}

      <section className="admin-users-panel dashboard-glass-card">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">Live queue</p>
            <h2>New matching requests ({openRequests.length})</h2>
          </div>
          <span className="dashboard-period-label">
            <Briefcase size={14} aria-hidden="true" />
            Requested
          </span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-user-table">
            <thead>
              <tr>
                <th scope="col">Tracking #</th>
                <th scope="col">Service</th>
                <th scope="col">Area & Address</th>
                <th scope="col">Scheduled</th>
                <th scope="col">Price</th>
                <th scope="col"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}>Loading requests…</td></tr>
              ) : openRequests.length ? (
                openRequests.map((job) => (
                  <tr className="admin-user-row" key={job.id}>
                    <td data-label="Tracking #"><strong>{job.trackingNumber}</strong></td>
                    <td data-label="Service">{job.service?.name || job.category}</td>
                    <td data-label="Area & Address">{job.area} · {job.address}</td>
                    <td data-label="Scheduled">{formatDateTime(job.scheduledAt)}</td>
                    <td data-label="Price">{formatCurrency(job.price)}</td>
                    <td className="admin-actions-cell" data-label="Action">
                      {isVerified ? (
                        <button
                          type="button"
                          className="admin-button admin-button-primary"
                          disabled={busyId === job.id}
                          onClick={() => handleAdvanceStatus(job)}
                        >
                          <CheckCircle2 size={15} aria-hidden="true" />
                          {busyId === job.id ? 'Accepting…' : 'Accept'}
                        </button>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">Verification required</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="admin-empty-cell" colSpan={6}>
                    <div className="admin-empty-state">
                      <strong>No open matching requests</strong>
                      <span>New matching bookings will appear here automatically in real time.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-users-panel dashboard-glass-card">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">Assigned to you</p>
            <h2>My jobs ({myJobs.length})</h2>
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-user-table">
            <thead>
              <tr>
                <th scope="col">Tracking #</th>
                <th scope="col">Service</th>
                <th scope="col">Customer</th>
                <th scope="col">Area</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}>Loading jobs…</td></tr>
              ) : myJobs.length ? (
                myJobs.map((job) => {
                  const nextStatus = NEXT_PROVIDER_STATUS[job.status]
                  return (
                    <tr className="admin-user-row" key={job.id}>
                      <td data-label="Tracking #"><strong>{job.trackingNumber}</strong></td>
                      <td data-label="Service">{job.service?.name || job.category}</td>
                      <td data-label="Customer">{job.customer?.name || job.customer?.username || 'Customer'}</td>
                      <td data-label="Area">{job.area}</td>
                      <td data-label="Status">
                        <span className="dashboard-role-badge" style={getStatusToneStyle(job.status)}>
                          {job.status}
                        </span>
                      </td>
                      <td className="admin-actions-cell" data-label="Actions">
                        <div className="admin-row-actions">
                          {nextStatus && (
                            <button
                              type="button"
                              className="admin-button admin-button-primary"
                              disabled={busyId === job.id}
                              onClick={() => handleAdvanceStatus(job)}
                            >
                              {busyId === job.id ? 'Updating…' : ACTION_LABEL[nextStatus]}
                            </button>
                          )}
                          <Link to={`/bookings/${job.id}`} className="admin-button admin-button-secondary">
                            Details
                            <ArrowRight size={14} aria-hidden="true" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td className="admin-empty-cell" colSpan={6}>
                    <div className="admin-empty-state">
                      <strong>No assigned jobs yet</strong>
                      <span>Accepted requests will appear here with step-by-step status controls.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {myJobs.length > 0 && (
        <section className="booking-chat-grid">
          {myJobs.map((job) => (
            <BookingChatPanel
              key={job.id}
              bookingId={job.id}
              providerAssigned={Boolean(job.provider)}
              status={job.status}
            />
          ))}
        </section>
      )}
    </div>
  )
}

export default ProviderJobs
