export const KNOWN_ROLES = Object.freeze(['customer', 'provider', 'admin'])

/**
 * Normalize user roles: legacy "user" and any unknown role fall back to "customer".
 */
export function normalizeRole(role) {
  const value = String(role || '').trim().toLowerCase()
  if (value === 'provider') return 'provider'
  if (value === 'admin') return 'admin'
  return 'customer'
}

export function formatCurrency(amount) {
  const num = Number(amount)
  if (!Number.isFinite(num)) return 'PKR 0'
  return `PKR ${num.toLocaleString()}`
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function getStatusToneStyle(status) {
  switch (status) {
    case 'Completed':
    case 'verified':
    case 'paid':
    case 'success':
      return {
        color: 'var(--success)',
        borderColor: 'color-mix(in srgb, var(--success) 35%, var(--border))',
        backgroundColor: 'color-mix(in srgb, var(--success) 10%, transparent)',
      }
    case 'Cancelled':
    case 'rejected':
    case 'failed':
      return {
        color: 'var(--danger)',
        borderColor: 'color-mix(in srgb, var(--danger) 35%, var(--border))',
        backgroundColor: 'color-mix(in srgb, var(--danger) 10%, transparent)',
      }
    case 'In Progress':
    case 'On the way':
    case 'Accepted':
    case 'pending':
      return {
        color: 'var(--warning)',
        borderColor: 'color-mix(in srgb, var(--warning) 35%, var(--border))',
        backgroundColor: 'color-mix(in srgb, var(--warning) 10%, transparent)',
      }
    default:
      return {
        color: 'var(--primary)',
        borderColor: 'color-mix(in srgb, var(--primary) 30%, var(--border))',
        backgroundColor: 'color-mix(in srgb, var(--primary) 10%, transparent)',
      }
  }
}
