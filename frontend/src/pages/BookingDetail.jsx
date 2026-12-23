import {
  ArrowLeft,
  Clock,
  CreditCard,
  FileText,
  MapPin,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../api/axios.js'
import AdminModal from '../components/AdminModal.jsx'
import BookingChatPanel from '../components/BookingChatPanel.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useToast } from '../components/toast/useToast.js'
import { useAuth } from '../context/useAuth.js'
import { useSocket } from '../context/useSocket.js'
import { formatCurrency, formatDateTime, getStatusToneStyle } from '../utils/roles.js'
import './Admin.css'

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function BookingDetail() {
  const { id } = useParams()
  const toast = useToast()
  const { user } = useAuth()
  const { lastStatusEvent } = useSocket()
  const [booking, setBooking] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelNote, setCancelNote] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [paying, setPaying] = useState(false)
  const [payError, setPayError] = useState('')
  const [needsTopup, setNeedsTopup] = useState(false)
  const idempotencyKeyRef = useRef(null)

  const loadBooking = useCallback(async () => {
    try {
      const [bookingRes, historyRes] = await Promise.all([
        api.get(`/bookings/${id}`),
        api.get(`/bookings/${id}/history`),
      ])
      setBooking(bookingRes.data?.booking || null)
      setHistory(historyRes.data?.history || [])
      setError('')
    } catch (err) {
      const message = err.response?.data?.message || 'Unable to load booking details.'
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }, [id, toast])

  useEffect(() => {
    let active = true
    idempotencyKeyRef.current = null
    Promise.all([
      api.get(`/bookings/${id}`),
      api.get(`/bookings/${id}/history`),
    ])
      .then(([bookingRes, historyRes]) => {
        if (!active) return
        setBooking(bookingRes.data?.booking || null)
        setHistory(historyRes.data?.history || [])
        setError('')
      })
      .catch((err) => {
        if (!active) return
        const message = err.response?.data?.message || 'Unable to load booking details.'
        setError(message)
        toast.error(message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id, toast])

  const lastStatusEventId = lastStatusEvent?.bookingId || lastStatusEvent?.booking?.id
  const lastStatusEventAt = lastStatusEvent?.receivedAt

  useEffect(() => {
    if (!lastStatusEventAt || lastStatusEventId !== id) return undefined
    let active = true
    Promise.all([
      api.get(`/bookings/${id}`),
      api.get(`/bookings/${id}/history`),
    ])
      .then(([bookingRes, historyRes]) => {
        if (!active) return
        setBooking(bookingRes.data?.booking || null)
        setHistory(historyRes.data?.history || [])
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [lastStatusEventAt, lastStatusEventId, id])

  const userId = String(user?.id || user?._id || '')
  const customerId = booking?.customer && typeof booking.customer === 'object'
    ? String(booking.customer.id || booking.customer._id || '')
    : String(booking?.customer || '')
  const isBookingCustomer = user?.role === 'customer' && customerId === userId

  const handlePayWithWallet = async () => {
    if (!booking || !isBookingCustomer || paying) return
    setPaying(true)
    setPayError('')
    setNeedsTopup(false)

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey()
    }

    try {
      const { data } = await api.post(
        `/bookings/${id}/pay`,
        {},
        { headers: { 'Idempotency-Key': idempotencyKeyRef.current } }
      )
      idempotencyKeyRef.current = null
      toast.success(data?.message || 'Payment confirmed!')
      await loadBooking()
    } catch (err) {
      const status = err.response?.status
      const message = err.response?.data?.message || 'Payment failed. You can retry safely.'
      if (status === 402) {
        idempotencyKeyRef.current = null
        setNeedsTopup(true)
      } else if (status && status < 500) {
        idempotencyKeyRef.current = null
      }
      setPayError(message)
      toast.error(message)
    } finally {
      setPaying(false)
    }
  }

  const handleCancelBooking = async (event) => {
    event.preventDefault()
    setCancelling(true)
    try {
      await api.patch(`/bookings/${id}/status`, {
        status: 'Cancelled',
        note: cancelNote.trim() || 'Cancelled by customer',
      })
      setCancelOpen(false)
      setCancelNote('')
      toast.success('Booking cancelled.')
      await loadBooking()
    } catch (err) {
      const message = err.response?.data?.message || 'Unable to cancel booking.'
      toast.error(message)
    } finally {
      setCancelling(false)
    }
  }

  if (loading) {
    return (
      <div className="dashboard-page admin-page">
        <div className="dashboard-glass-card p-6" role="status">Loading booking…</div>
      </div>
    )
  }

  if (error || !booking) {
    return (
      <div className="dashboard-page admin-page">
        <p className="admin-feedback admin-feedback-error" role="alert">
          <span>{error || 'Booking not found.'}</span>
          <Link to="/bookings" className="admin-text-button">Back to bookings</Link>
        </p>
      </div>
    )
  }

  const canCancel = (isBookingCustomer || user?.role === 'admin') &&
    (booking.status === 'Requested' || booking.status === 'Accepted')
  const canPay = isBookingCustomer && booking.paymentStatus === 'unpaid' && booking.status !== 'Cancelled'

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Tracking #{booking.trackingNumber}</p>
          <h2 className="admin-page-title">{booking.service?.name || 'Service Booking'}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="dashboard-role-badge" style={getStatusToneStyle(booking.status)}>
              {booking.status}
            </span>
            <span className="dashboard-role-badge" style={getStatusToneStyle(booking.paymentStatus)}>
              Payment: {booking.paymentStatus}
            </span>
            <span className="dashboard-role-badge">
              {formatCurrency(booking.price)}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/bookings" className="admin-button admin-button-secondary">
            <ArrowLeft size={16} aria-hidden="true" />
            My Bookings
          </Link>
          {booking.paymentStatus === 'paid' && (
            <Link to={`/bookings/${booking.id}/receipt`} className="admin-button admin-button-primary">
              <FileText size={16} aria-hidden="true" />
              View receipt
            </Link>
          )}
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="dashboard-glass-card space-y-4 p-5 lg:col-span-2">
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-eyebrow">Details</p>
              <h2>Visit information</h2>
            </div>
          </div>

          <dl className="grid gap-4 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Category</dt>
              <dd className="mt-1 capitalize text-[var(--text)]">{booking.category}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Scheduled</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-[var(--text)]">
                <Clock size={14} aria-hidden="true" />
                {formatDateTime(booking.scheduledAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Area</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-[var(--text)]">
                <MapPin size={14} aria-hidden="true" />
                {booking.area}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Address</dt>
              <dd className="mt-1 text-[var(--text)]">{booking.address}</dd>
            </div>
            {booking.notes && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Notes</dt>
                <dd className="mt-1 text-[var(--text-muted)]">{booking.notes}</dd>
              </div>
            )}
          </dl>

          {isBookingCustomer && payError && (
            <div className="admin-feedback admin-feedback-error" role="alert">
              <span>{payError}</span>
              {needsTopup && (
                <Link to="/wallet" className="admin-text-button">Top up wallet</Link>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            {canPay && (
              <button
                type="button"
                className="admin-button admin-button-primary"
                disabled={paying}
                onClick={handlePayWithWallet}
              >
                <CreditCard size={16} aria-hidden="true" />
                {paying ? 'Processing payment…' : `Pay with wallet (${formatCurrency(booking.price)})`}
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                className="admin-button admin-button-danger"
                onClick={() => setCancelOpen(true)}
              >
                <XCircle size={16} aria-hidden="true" />
                Cancel booking
              </button>
            )}
          </div>
        </section>

        <section className="dashboard-glass-card space-y-4 p-5">
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-eyebrow">Specialist</p>
              <h2>Assigned provider</h2>
            </div>
          </div>
          {booking.provider ? (
            <div className="flex items-center gap-3">
              <UserAvatar name={booking.provider.name || booking.provider.username} src={booking.provider.avatar} className="dashboard-avatar" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--text)]">
                  {booking.provider.name || booking.provider.username}
                </p>
                <span className="dashboard-role-badge" style={getStatusToneStyle('verified')}>
                  <ShieldCheck size={12} aria-hidden="true" />
                  Verified Provider
                </span>
                {booking.provider.phone && (
                  <p className="text-xs text-[var(--text-muted)]">{booking.provider.phone}</p>
                )}
              </div>
            </div>
          ) : (
            <p className="dashboard-muted-copy">
              Waiting for a verified provider in {booking.area} to accept this request.
            </p>
          )}
        </section>
      </div>

      <BookingChatPanel
        bookingId={booking.id}
        providerAssigned={Boolean(booking.provider)}
        status={booking.status}
      />

      <section className="dashboard-content-card dashboard-glass-card p-5">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">Append-only audit trail</p>
            <h2>Status timeline</h2>
          </div>
        </div>

        {history.length ? (
          <ol className="dashboard-activity-list">
            {history.map((entry) => (
              <li key={entry.id} className="dashboard-activity-row" data-tone="primary">
                <span className="dashboard-activity-icon">
                  <Clock size={15} aria-hidden="true" />
                </span>
                <span className="dashboard-activity-copy">
                  <strong>{entry.status}</strong>
                  <span>
                    Updated by {entry.changedBy?.name || entry.changedBy?.username || entry.role} ({entry.role})
                    {entry.note ? ` — ${entry.note}` : ''}
                  </span>
                </span>
                <time>{formatDateTime(entry.at)}</time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="dashboard-empty-state">No status history recorded yet.</p>
        )}
      </section>

      {cancelOpen && (
        <AdminModal
          title="Cancel this booking?"
          description={`You are cancelling ${booking.trackingNumber}. This cannot be undone.`}
          onClose={() => setCancelOpen(false)}
        >
          <form className="admin-modal-form" onSubmit={handleCancelBooking}>
            <label className="admin-form-field">
              <span>Reason (optional)</span>
              <input
                data-modal-autofocus
                type="text"
                value={cancelNote}
                placeholder="Reason for cancelling"
                onChange={(event) => setCancelNote(event.target.value)}
              />
            </label>
            <div className="admin-modal-actions">
              <button type="button" className="admin-button admin-button-secondary" onClick={() => setCancelOpen(false)}>
                Keep booking
              </button>
              <button type="submit" className="admin-button admin-button-danger" disabled={cancelling}>
                {cancelling ? 'Cancelling…' : 'Confirm cancel'}
              </button>
            </div>
          </form>
        </AdminModal>
      )}
    </div>
  )
}

export default BookingDetail
