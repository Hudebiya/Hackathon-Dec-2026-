import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import brand from '../config/brand.js'

function Privacy() {
  useEffect(() => {
    document.title = `${brand.name} — Privacy Policy`
  }, [])

  return (
    <main className="welcome-scene">
      <section className="welcome-card text-left" aria-labelledby="privacy-title">
        <p className="welcome-wordmark">{brand.name}</p>
        <h1 id="privacy-title" className="mt-3 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.04em] text-[var(--text)]">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">
          {brand.name} is a demonstration and portfolio project. No personal data is sold, shared with advertisers, or used for commercial profiling.
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-[var(--text-muted)]">
          <li>Account details (name, email, hashed password, profile info, and bookings) are stored solely to demonstrate application workflows.</li>
          <li>Wallet balances and receipts are simulated inside the database without connecting to any real payment processor.</li>
          <li>Authentication tokens are stored in browser localStorage when “Remember me” is checked, or sessionStorage otherwise.</li>
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-4 text-sm">
          <Link to="/" className="welcome-enter-button mt-0 gap-2">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to sign in
          </Link>
          <Link to="/terms" className="font-semibold text-[var(--accent-foreground)] underline underline-offset-4">
            Terms of Service
          </Link>
        </div>
      </section>
    </main>
  )
}

export default Privacy
