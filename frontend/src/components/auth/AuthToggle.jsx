function AuthToggle({ mode, onChange }) {
  return (
    <div
      role="tablist"
      aria-label="Choose sign-in or sign-up"
      className="grid grid-cols-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-1"
    >
      {['login', 'signup'].map((tab) => {
        const selected = mode === tab
        const label = tab === 'login' ? 'Log in' : 'Create account'

        return (
          <button
            key={tab}
            id={`${tab}-tab`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls="auth-form-panel"
            onClick={() => onChange(tab)}
            className={`relative rounded-lg px-3 py-2.5 text-sm font-semibold transition-all duration-200 ${
              selected
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-[0_2px_12px_color-mix(in_srgb,var(--primary)_14%,transparent)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

export default AuthToggle
