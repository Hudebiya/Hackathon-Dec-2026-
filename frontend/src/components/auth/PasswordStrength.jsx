import { Check } from 'lucide-react'

const levels = [
  { name: 'Weak', color: 'var(--danger)' },
  { name: 'Medium', color: 'var(--warning)' },
  { name: 'Strong', color: 'var(--success)' },
]

function getStrength(password) {
  if (!password) return 0

  const checks = [
    password.length >= 8,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ]
  const score = checks.filter(Boolean).length

  if (score <= 1) return 1
  if (score <= 3) return 2
  return 3
}

function PasswordStrength({ password }) {
  const strength = getStrength(password)
  const level = levels[strength - 1]
  const checks = [
    { label: '8+ characters', satisfied: password.length >= 8 },
    { label: 'A number', satisfied: /\d/.test(password) },
    { label: 'An uppercase letter', satisfied: /[A-Z]/.test(password) },
    { label: 'A symbol', satisfied: /[^a-zA-Z0-9]/.test(password) },
  ]

  return (
    <div className="space-y-2 px-1" aria-live="polite">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--text-muted)]">Password strength</span>
        <span className="font-semibold" style={{ color: level?.color ?? 'var(--text-muted)' }}>
          {level?.name ?? 'Add a password'}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
        {levels.map((item, index) => (
          <span
            key={item.name}
            className="h-1 rounded-full transition-colors duration-300"
            style={{
              backgroundColor: strength > index ? item.color : 'var(--border)',
            }}
          />
        ))}
      </div>
      <span className="sr-only">
        {level ? `${level.name} password strength` : 'No password entered'}
      </span>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 pt-0.5 text-[10px] text-[var(--text-muted)]">
        {checks.map(({ label, satisfied }) => (
          <li key={label} className="flex items-center gap-1.5">
            <span
              className={`password-check-mark${satisfied ? ' is-satisfied' : ''}`}
              aria-hidden="true"
            >
              {satisfied && <Check size={11} strokeWidth={3} />}
            </span>
            <span className={satisfied ? 'text-[var(--success)]' : ''}>{label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default PasswordStrength
