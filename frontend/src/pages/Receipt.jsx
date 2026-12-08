import { ArrowLeft, CheckCircle2, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../api/axios.js'
import { useToast } from '../components/toast/useToast.js'
import brand from '../config/brand.js'
import { formatCurrency, formatDateTime } from '../utils/roles.js'
import './Admin.css'

function Receipt() {
  const { id } = useParams()
  const toast = useToast()
  const [receipt, setReceipt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.get(`/bookings/${id}/receipt`)
      .then(({ data }) => {
        if (active) setReceipt(data?.receipt || null)
      })
      .catch((err) => {
        if (!active) return
        const message = err.response?.data?.message || 'Receipt is not available for this booking.'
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

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading print:hidden">
        <div>
          <p className="dashboard-eyebrow">Official Payment Record</p>
          <h2 className="admin-page-title">Payment Receipt</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/bookings/${id}`} className="admin-button admin-button-secondary">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to booking
          </Link>
          {receipt && (
            <button type="button" className="admin-button admin-button-primary" onClick={() => window.print()}>
              <Printer size={16} aria-hidden="true" />
              Print receipt
            </button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="dashboard-glass-card p-6" role="status">Loading receipt…</div>
      ) : error || !receipt ? (
        <p className="admin-feedback admin-feedback-error" role="alert">
          {error || 'Receipt not found.'}
        </p>
      ) : (
        <article className="dashboard-glass-card mx-auto w-full max-w-xl space-y-6 p-6 sm:p-8 print:border print:shadow-none">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <p className="dashboard-eyebrow">{brand.name} Services</p>
              <h3 className="font-[var(--font-display)] text-xl font-bold text-[var(--text)]">
                {receipt.receiptNumber}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">Simulated Wallet Receipt</p>
            </div>
            <span className="dashboard-role-badge" style={{ color: 'var(--success)', borderColor: 'var(--success)' }}>
              <CheckCircle2 size={13} aria-hidden="true" />
              {receipt.paymentStatus}
            </span>
          </div>

          <dl className="grid gap-4 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Tracking Number</dt>
              <dd className="mt-1 font-bold text-[var(--text)]">{receipt.trackingNumber}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Paid At</dt>
              <dd className="mt-1 text-[var(--text)]">{formatDateTime(receipt.paidAt)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Service</dt>
              <dd className="mt-1 text-[var(--text)]">
                {receipt.service?.name || 'Service'} ({receipt.service?.category || '—'})
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-[var(--text-muted)]">Customer</dt>
              <dd className="mt-1 text-[var(--text)]">
                {receipt.customer?.name || 'Customer'}
                {receipt.customer?.email ? ` (${receipt.customer.email})` : ''}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4">
            <span className="text-sm font-semibold text-[var(--text-muted)]">Total Paid</span>
            <strong className="font-[var(--font-display)] text-2xl font-bold text-[var(--primary)]">
              {formatCurrency(receipt.amount)}
            </strong>
          </div>
        </article>
      )}
    </div>
  )
}

export default Receipt
