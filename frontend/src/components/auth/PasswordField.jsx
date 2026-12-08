import { Check, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useState } from 'react'

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  error,
  isValid = false,
}) {
  const [visible, setVisible] = useState(false)
  const errorId = `${id}-error`
  const visibilityLabel = visible ? 'Hide password' : 'Show password'

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          placeholder=" "
          required
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="auth-field-input peer h-14 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] pb-1 pl-11 pr-24 pt-5 text-sm text-[var(--text)] transition duration-200 placeholder:text-transparent hover:border-[color-mix(in_srgb,var(--primary)_55%,transparent)] focus:border-[var(--primary)] focus:outline-none focus:ring-4 focus:ring-[color-mix(in_srgb,var(--primary)_18%,transparent)]"
        />
        <LockKeyhole
          aria-hidden="true"
          size={17}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] transition-colors duration-200 peer-focus:text-[var(--primary)]"
        />
        <label
          htmlFor={id}
          className="pointer-events-none absolute left-11 top-1/2 -translate-y-1/2 text-sm text-[var(--text-muted)] transition-all peer-focus:top-3.5 peer-focus:translate-y-0 peer-focus:text-[10px] peer-focus:font-semibold peer-focus:uppercase peer-focus:tracking-[0.12em] peer-[:not(:placeholder-shown)]:top-3.5 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-[10px] peer-[:not(:placeholder-shown)]:font-semibold peer-[:not(:placeholder-shown)]:uppercase peer-[:not(:placeholder-shown)]:tracking-[0.12em]"
        >
          {label}
        </label>
        {isValid && !error && (
          <Check
            aria-hidden="true"
            size={17}
            className="field-valid-check absolute right-16 top-1/2 -translate-y-1/2 text-[var(--success)]"
          />
        )}
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visibilityLabel}
          aria-pressed={visible}
          className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          {visible ? (
            <EyeOff aria-hidden="true" size={17} />
          ) : (
            <Eye aria-hidden="true" size={17} />
          )}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="px-1 text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  )
}

export default PasswordField
