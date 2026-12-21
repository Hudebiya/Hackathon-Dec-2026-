import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import brand from '../config/brand.js'

function Terms() {
  useEffect(() => {
    document.title = `${brand.name} — Terms of Service`
  }, [])

  return (
    <main className="welcome-scene">
      <section className="welcome-card text-left" aria-labelledby="terms-title">
        <p className="welcome-wordmark">{brand.name}</p>
        <h1 id="terms-title" className="mt-3 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.04em] text-[var(--text)]">
          Terms of Service
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">
          {brand.name} is a portfolio and demonstration web application for verified home and health service bookings.
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-[var(--text-muted)]">
          <li>Accounts, service listings, and bookings created on this site are for demonstration purposes only.</li>
          <li>The wallet and payment receipts are simulated; no real money, banking credentials, or commercial transactions are processed.</li>
          <li>Do not submit sensitive personal, medical, or financial information when testing the portal.</li>
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-4 text-sm">
          <Link to="/" className="welcome-enter-button mt-0 gap-2">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to sign in
          </Link>
          <Link to="/privacy" className="font-semibold text-[var(--accent-foreground)] underline underline-offset-4">
            Privacy Policy
          </Link>
        </div>
      </section>
    </main>
  )
}

export default Terms
