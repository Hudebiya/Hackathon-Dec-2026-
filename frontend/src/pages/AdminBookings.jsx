import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import api from '../api/axios.js'
import { formatCurrency, formatDateTime, getStatusToneStyle } from '../utils/roles.js'
import './Admin.css'

const pageSize = 10
const bookingStatuses = ['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled']
const bookingCategories = ['home', 'health']

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || fallback
}

function toDateTimeBoundary(value, endOfDay = false) {
  if (!value) return ''
  return `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`
}

function BookingTableSkeleton() {
  return (
    <tbody aria-hidden="true">
      {[0, 1, 2, 3].map((row) => (
        <tr className="admin-user-row" key={row}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((cell) => (
            <td key={cell}>
              <span className="dashboard-skeleton admin-table-skeleton" />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )
}

function AdminBookings() {
  const [bookings, setBookings] = useState([])
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [areaInput, setAreaInput] = useState('')
  const [debouncedArea, setDebouncedArea] = useState('')
  const [filters, setFilters] = useState({
    status: '',
    category: '',
    from: '',
    to: '',
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    const nextSearch = search.trim()
    if (nextSearch === debouncedSearch) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      setPage(1)
      setDebouncedSearch(nextSearch)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, debouncedSearch])

  useEffect(() => {
    const nextArea = areaInput.trim()
    if (nextArea === debouncedArea) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      setPage(1)
      setDebouncedArea(nextArea)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [areaInput, debouncedArea])

  useEffect(() => {
    let active = true
    const params = {
      q: debouncedSearch,
      page,
      limit: pageSize,
    }
    if (filters.status) params.status = filters.status
    if (filters.category) params.category = filters.category
    if (debouncedArea) params.area = debouncedArea
    if (filters.from) params.from = toDateTimeBoundary(filters.from)
    if (filters.to) params.to = toDateTimeBoundary(filters.to, true)

    api.get('/admin/bookings', { params })
      .then(({ data }) => {
        if (!active) return
        setBookings(data.bookings || [])
        setTotal(data.total ?? 0)
        setPages(data.pages ?? 0)
        setError('')
      })
      .catch((requestError) => {
        if (active) {
          setError(getErrorMessage(requestError, 'Unable to load bookings. Please try again.'))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [debouncedSearch, debouncedArea, filters, page, refresh])

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
    setLoading(true)
    setError('')
  }

  const clearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setAreaInput('')
    setDebouncedArea('')
    setFilters({ status: '', category: '', from: '', to: '' })
    setPage(1)
    setLoading(true)
    setError('')
  }

  const pagesForControls = Math.max(1, pages)
  const firstBooking = total ? (page - 1) * pageSize + 1 : 0
  const lastBooking = Math.min(page * pageSize, total)
  const hasActiveFilters = Boolean(
    search.trim() ||
    filters.status ||
    filters.category ||
    areaInput.trim() ||
    filters.from ||
    filters.to
  )

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading">
        <div>
          <p className="dashboard-eyebrow">Administration</p>
          <h2 className="admin-page-title">Bookings</h2>
          <p className="dashboard-muted-copy">
            Search and review service bookings across the workspace.
          </p>
        </div>
      </header>

      <section className="admin-users-panel dashboard-glass-card" aria-label="Booking management">
        <div className="admin-users-toolbar flex-wrap">
          <label className="admin-search-field">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search bookings by tracking number</span>
            <input
              type="search"
              value={search}
              placeholder="Tracking number"
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label className="admin-select-field">
            <span className="sr-only">Filter bookings by status</span>
            <select
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value)}
            >
              <option value="">All statuses</option>
              {bookingStatuses.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>

          <label className="admin-select-field">
            <span className="sr-only">Filter bookings by category</span>
            <select
              value={filters.category}
              onChange={(event) => updateFilter('category', event.target.value)}
            >
              <option value="">All categories</option>
              {bookingCategories.map((category) => (
                <option key={category} value={category}>
                  {category[0].toUpperCase() + category.slice(1)}
                </option>
              ))}
            </select>
          </label>

          <label className="admin-search-field">
            <span className="sr-only">Filter bookings by area</span>
            <input
              type="search"
              value={areaInput}
              placeholder="Area"
              onChange={(event) => setAreaInput(event.target.value)}
            />
          </label>

          <label className="admin-form-field min-w-[9rem] flex-1">
            <span>From</span>
            <input
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(event) => updateFilter('from', event.target.value)}
            />
          </label>

          <label className="admin-form-field min-w-[9rem] flex-1">
            <span>To</span>
            <input
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(event) => updateFilter('to', event.target.value)}
            />
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              className="admin-button admin-button-secondary"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          )}

          <span className="admin-total-count">
            {total} {total === 1 ? 'booking' : 'bookings'}
          </span>
        </div>

        {error && (
          <div className="admin-feedback admin-feedback-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="admin-text-button"
              onClick={() => {
                setLoading(true)
                setError('')
                setRefresh((value) => value + 1)
              }}
            >
              Try again
            </button>
          </div>
        )}

        <div className="admin-table-wrap">
          {loading && <p className="sr-only" role="status">Loading bookings</p>}
          <table className="admin-user-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Tracking</th>
                <th scope="col">Customer</th>
                <th scope="col">Service</th>
                <th scope="col">Category</th>
                <th scope="col">Area</th>
                <th scope="col">Status</th>
                <th scope="col">Scheduled</th>
                <th scope="col">Amount</th>
                <th scope="col">Payment</th>
                <th scope="col">Provider</th>
                <th scope="col">Created</th>
              </tr>
            </thead>
            {loading ? (
              <BookingTableSkeleton />
            ) : error ? (
              <tbody>
                <tr>
                  <td className="admin-empty-cell" colSpan={11}>
                    <div className="admin-empty-state">
                      <strong>Unable to load bookings</strong>
                      <span>Use the retry control above to try again.</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            ) : bookings.length ? (
              <tbody>
                {bookings.map((booking) => (
                  <tr className="admin-user-row" key={booking.trackingNumber}>
                    <td data-label="Tracking"><strong>{booking.trackingNumber}</strong></td>
                    <td data-label="Customer">
                      <div className="flex min-w-0 flex-col gap-1">
                        <strong>{booking.customer?.name || '—'}</strong>
                        <span className="admin-user-email">{booking.customer?.email || '—'}</span>
                      </div>
                    </td>
                    <td data-label="Service">{booking.service || '—'}</td>
                    <td data-label="Category">{booking.category || '—'}</td>
                    <td data-label="Area">{booking.area || '—'}</td>
                    <td data-label="Status">
                      <span className="dashboard-role-badge" style={getStatusToneStyle(booking.status)}>
                        {booking.status}
                      </span>
                    </td>
                    <td data-label="Scheduled">
                      <time dateTime={booking.scheduledAt || undefined}>
                        {formatDateTime(booking.scheduledAt)}
                      </time>
                    </td>
                    <td data-label="Amount">{formatCurrency(booking.price)}</td>
                    <td data-label="Payment">
                      <span className="dashboard-role-badge" style={getStatusToneStyle(booking.paymentStatus)}>
                        {booking.paymentStatus || 'unpaid'}
                      </span>
                    </td>
                    <td data-label="Provider">{booking.provider || '—'}</td>
                    <td data-label="Created">
                      <time dateTime={booking.createdAt || undefined}>
                        {formatDateTime(booking.createdAt)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            ) : (
              <tbody>
                <tr>
                  <td className="admin-empty-cell" colSpan={11}>
                    <div className="admin-empty-state">
                      <strong>{hasActiveFilters ? 'No matching bookings' : 'No bookings yet'}</strong>
                      <span>
                        {hasActiveFilters
                          ? 'Try adjusting your search or filters.'
                          : 'Service bookings will appear here.'}
                      </span>
                    </div>
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>

        <div className="admin-pagination" aria-label="Booking list pagination">
          <p>Showing {firstBooking}–{lastBooking} of {total}</p>
          <div className="admin-pagination-controls">
            <span>Page {Math.min(page, pagesForControls)} of {pagesForControls}</span>
            <button
              type="button"
              className="admin-icon-button"
              aria-label="Previous page"
              disabled={loading || page <= 1}
              onClick={() => {
                setLoading(true)
                setError('')
                setPage((value) => Math.max(1, value - 1))
              }}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="admin-icon-button"
              aria-label="Next page"
              disabled={loading || page >= pagesForControls}
              onClick={() => {
                setLoading(true)
                setError('')
                setPage((value) => value + 1)
              }}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default AdminBookings
