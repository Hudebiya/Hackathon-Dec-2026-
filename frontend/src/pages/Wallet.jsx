import { CreditCard, FileText, PlusCircle, Wallet as WalletIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios.js'
import DashboardStatCard from '../components/DashboardStatCard.jsx'
import { useToast } from '../components/toast/useToast.js'
import { formatCurrency, formatDateTime, getStatusToneStyle } from '../utils/roles.js'
import './Admin.css'

const PRESET_AMOUNTS = [1000, 2500, 5000, 10000]

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `topup-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function Wallet() {
  const toast = useToast()
  const [walletBalance, setWalletBalance] = useState(0)
  const [payments, setPayments] = useState([])
  const [amount, setAmount] = useState('2500')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const idempotencyKeyRef = useRef(null)

  useEffect(() => {
    let active = true
    api.get('/wallet')
      .then(({ data }) => {
        if (!active) return
        setWalletBalance(data?.walletBalance ?? 0)
        setPayments(data?.payments || [])
        setError('')
      })
      .catch((err) => {
        if (!active) return
        const message = err.response?.data?.message || 'Unable to load wallet.'
        setError(message)
        toast.error(message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [toast])

  const handleAmountChange = (nextAmount) => {
    if (nextAmount !== amount) {
      idempotencyKeyRef.current = null
      setAmount(nextAmount)
    }
  }

  const handleTopup = async (event) => {
    event.preventDefault()
    if (submitting) return
    const numeric = Number(amount)
    if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 50000) {
      toast.error('Enter a top-up amount between 1 and 50,000.')
      return
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey()
    }

    setSubmitting(true)
    try {
      const { data } = await api.post(
        '/wallet/topup',
        { amount: numeric },
        { headers: { 'Idempotency-Key': idempotencyKeyRef.current } }
      )
      idempotencyKeyRef.current = null
      setWalletBalance(data.walletBalance)
      toast.success(`${data.message} Balance: ${formatCurrency(data.walletBalance)}`)
    } catch (err) {
      const status = err.response?.status
      if (status && status < 500) {
        idempotencyKeyRef.current = null
      }
      toast.error(err.response?.data?.message || 'Top-up failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Simulated Payments</p>
          <h2 className="admin-page-title">Wallet</h2>
          <p className="dashboard-muted-copy">
            Top up your simulated Sahulat balance and review booking payments.
          </p>
        </div>
      </header>

      {error && <p className="admin-feedback admin-feedback-error" role="alert">{error}</p>}

      <div className="dashboard-stat-grid">
        <DashboardStatCard
          icon={WalletIcon}
          label="Wallet balance (PKR)"
          value={loading ? 0 : walletBalance}
          note="Simulated demo balance"
          index={0}
        />
        <DashboardStatCard
          icon={CreditCard}
          label="Recent payments"
          value={payments.length}
          note="Last 20 transactions"
          index={1}
        />
      </div>

      <section className="admin-users-panel dashboard-glass-card">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">Demo credit</p>
            <h2>Simulated top-up</h2>
          </div>
          <span className="dashboard-role-badge">Simulated · Max PKR 50,000</span>
        </div>

        <form className="flex flex-wrap items-end gap-3" onSubmit={handleTopup}>
          <label className="admin-form-field min-w-[12rem] flex-1">
            <span>Amount (PKR)</span>
            <input
              type="number"
              min="1"
              max="50000"
              value={amount}
              onChange={(event) => handleAmountChange(event.target.value)}
              required
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {PRESET_AMOUNTS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="admin-button admin-button-secondary"
                onClick={() => handleAmountChange(String(preset))}
              >
                +{preset.toLocaleString()}
              </button>
            ))}
          </div>
          <button type="submit" className="admin-button admin-button-primary" disabled={submitting}>
            <PlusCircle size={16} aria-hidden="true" />
            {submitting ? 'Adding…' : 'Add funds'}
          </button>
        </form>
      </section>

      <section className="admin-users-panel dashboard-glass-card">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">History</p>
            <h2>Payments</h2>
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-user-table">
            <thead>
              <tr>
                <th scope="col">Receipt #</th>
                <th scope="col">Booking</th>
                <th scope="col">Amount</th>
                <th scope="col">Status</th>
                <th scope="col">Date</th>
                <th scope="col"><span className="sr-only">Receipt</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}>Loading payments…</td></tr>
              ) : payments.length ? (
                payments.map((payment) => {
                  const bookingId = payment.booking?.id || payment.booking
                  return (
                    <tr className="admin-user-row" key={payment.id}>
                      <td data-label="Receipt #"><strong>{payment.receiptNumber}</strong></td>
                      <td data-label="Booking">{payment.booking?.trackingNumber || bookingId}</td>
                      <td data-label="Amount">{formatCurrency(payment.amount)}</td>
                      <td data-label="Status">
                        <span className="dashboard-role-badge" style={getStatusToneStyle(payment.status)}>
                          {payment.status}
                        </span>
                      </td>
                      <td data-label="Date">{formatDateTime(payment.createdAt)}</td>
                      <td className="admin-actions-cell" data-label="Receipt">
                        {payment.status === 'success' && bookingId ? (
                          <Link to={`/bookings/${bookingId}/receipt`} className="admin-button admin-button-secondary">
                            <FileText size={14} aria-hidden="true" />
                            Receipt
                          </Link>
                        ) : '—'}
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td className="admin-empty-cell" colSpan={6}>
                    <div className="admin-empty-state">
                      <strong>No payments yet</strong>
                      <span>Pay for a booking from its detail page to see receipts here.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default Wallet
