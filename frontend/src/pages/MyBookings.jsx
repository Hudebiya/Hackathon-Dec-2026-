import { ArrowRight, ChevronLeft, ChevronRight, ClipboardList, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios.js'
import { useToast } from '../components/toast/useToast.js'
import { useSocket } from '../context/useSocket.js'
import { formatCurrency, formatDateTime, getStatusToneStyle } from '../utils/roles.js'
import './Admin.css'

const BOOKING_STATUSES = ['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled']

function MyBookings() {
  const toast = useToast()
  const { lastStatusEvent } = useSocket()
  const [bookings, setBookings] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const params = { page, limit: 10 }
    if (statusFilter) params.status = statusFilter
    if (search.trim()) params.q = search.trim()

    api.get('/bookings', { params })
      .then(({ data }) => {
        if (!active) return
        setBookings(data?.bookings || [])
        setTotal(data?.total || 0)
        setPages(Math.max(1, data?.pages || 1))
        setError('')
      })
      .catch((err) => {
        if (!active) return
        const message = err.response?.data?.message || 'Unable to load your bookings.'
        setError(message)
        toast.error(message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [page, statusFilter, search, lastStatusEvent, toast])

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Requests</p>
          <h2 className="admin-page-title">My Bookings</h2>
          <p className="dashboard-muted-copy">
            Track live status updates, pay with your wallet, and view receipts.
          </p>
        </div>
        <Link to="/services" className="admin-button admin-button-primary">
          <ClipboardList size={16} aria-hidden="true" />
          New booking
        </Link>
      </header>

      <section className="admin-users-panel dashboard-glass-card dashboard-enter" style={{ '--enter-index': 1 }}>
        <div className="admin-users-toolbar">
          <label className="admin-search-field">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search by tracking number</span>
            <input
              type="search"
              value={search}
              placeholder="Search tracking # (e.g. SH-2026-0001)"
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
          </label>
          <label className="admin-select-field">
            <span className="sr-only">Filter by status</span>
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All statuses</option>
              {BOOKING_STATUSES.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
          <span className="admin-total-count">{total} {total === 1 ? 'booking' : 'bookings'}</span>
        </div>

        {error && <p className="admin-feedback admin-feedback-error" role="alert">{error}</p>}

        <div className="admin-table-wrap">
          <table className="admin-user-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Tracking #</th>
                <th scope="col">Service</th>
                <th scope="col">Area</th>
                <th scope="col">Scheduled</th>
                <th scope="col">Amount</th>
                <th scope="col">Status</th>
                <th scope="col">Payment</th>
                <th scope="col"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3].map((row) => (
                  <tr className="admin-user-skeleton-row" key={row}>
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((cell) => (
                      <td key={cell}><span className="dashboard-skeleton admin-table-skeleton" /></td>
                    ))}
                  </tr>
                ))
              ) : bookings.length ? (
                bookings.map((booking) => (
                  <tr className="admin-user-row" key={booking.id}>
                    <td data-label="Tracking #">
                      <strong>{booking.trackingNumber}</strong>
                    </td>
                    <td data-label="Service">
                      <span>{booking.service?.name || 'Service'}</span>
                    </td>
                    <td data-label="Area">{booking.area}</td>
                    <td data-label="Scheduled">{formatDateTime(booking.scheduledAt)}</td>
                    <td data-label="Amount">{formatCurrency(booking.price)}</td>
                    <td data-label="Status">
                      <span className="dashboard-role-badge" style={getStatusToneStyle(booking.status)}>
                        {booking.status}
                      </span>
                    </td>
                    <td data-label="Payment">
                      <span className="dashboard-role-badge" style={getStatusToneStyle(booking.paymentStatus)}>
                        {booking.paymentStatus}
                      </span>
                    </td>
                    <td className="admin-actions-cell" data-label="Action">
                      <Link to={`/bookings/${booking.id}`} className="admin-button admin-button-secondary">
                        View
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="admin-empty-cell" colSpan={8}>
                    <div className="admin-empty-state">
                      <strong>No bookings found</strong>
                      <span>Browse services to create your first Sahulat booking.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="admin-pagination">
          <p>Page {page} of {pages}</p>
          <div className="admin-pagination-controls">
            <button
              type="button"
              className="admin-icon-button"
              aria-label="Previous page"
              disabled={loading || page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="admin-icon-button"
              aria-label="Next page"
              disabled={loading || page >= pages}
              onClick={() => setPage((value) => value + 1)}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default MyBookings
