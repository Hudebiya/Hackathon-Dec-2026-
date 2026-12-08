import { BadgeCheck, Check, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import brand from '../config/brand.js'
import { normalizeRole } from '../utils/roles.js'

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function getRoleDetails(role) {
  const normalizedRole = normalizeRole(role)
  const Icon =
    normalizedRole === 'admin'
      ? ShieldCheck
      : normalizedRole === 'customer'
        ? UserRound
        : BadgeCheck
  const label = normalizedRole[0].toUpperCase() + normalizedRole.slice(1)
  return { Icon, label }
}

function Welcome() {
  const { user, completeWelcomeTransition } = useAuth()
  const navigate = useNavigate()
  const [alreadyShown] = useState(() => {
    try {
      return window.sessionStorage.getItem('welcomeShown') === 'true'
    } catch {
      return false
    }
  })
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  const enterButtonRef = useRef(null)
  const displayName = (user?.name || user?.username || 'there').trim().split(/\s+/)[0]
  const greeting = getGreeting()
  const { Icon: RoleIcon, label: roleLabel } = getRoleDetails(user?.role)

  useEffect(() => {
    document.title = `${brand.name} — Welcome`
  }, [])

  useEffect(() => {
    completeWelcomeTransition()
  }, [completeWelcomeTransition])

  useEffect(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updateMotionPreference = (event) => setPrefersReducedMotion(event.matches)
    motionPreference.addEventListener('change', updateMotionPreference)
    return () => motionPreference.removeEventListener('change', updateMotionPreference)
  }, [])

  useEffect(() => {
    if (alreadyShown) return
    try {
      window.sessionStorage.setItem('welcomeShown', 'true')
    } catch {
      // Continue showing Welcome when session storage is unavailable.
    }
  }, [alreadyShown])

  useEffect(() => {
    if (alreadyShown) return undefined
    const timer = window.setTimeout(
      () => navigate('/dashboard', { replace: true }),
      prefersReducedMotion ? 1500 : 3500
    )
    return () => window.clearTimeout(timer)
  }, [alreadyShown, navigate, prefersReducedMotion])

  useEffect(() => {
    if (!alreadyShown) enterButtonRef.current?.focus()
  }, [alreadyShown])

  if (alreadyShown) return <Navigate to="/dashboard" replace />

  return (
    <main className="welcome-scene">
      <section className="welcome-card welcome-card-enter" aria-labelledby="welcome-heading">
        <div className="welcome-check-ring" aria-hidden="true">
          <Check className="welcome-check" size={34} strokeWidth={2.5} />
        </div>

        <p className="welcome-wordmark">{brand.name}</p>
        <p className="welcome-tagline">Welcome to {brand.name}</p>

        <h1 id="welcome-heading" className="welcome-greeting" role="status" aria-live="polite">
          {greeting}, {displayName}
        </h1>

        <span className="welcome-role">
          <RoleIcon size={15} aria-hidden="true" />
          {roleLabel}
        </span>

        <div className="welcome-progress" aria-hidden="true">
          <span
            className={`welcome-progress-fill${prefersReducedMotion ? ' welcome-progress-static' : ''}`}
          />
        </div>
        <p className="welcome-progress-label">
          <Sparkles size={15} aria-hidden="true" />
          Setting up your workspace...
        </p>

        <button
          ref={enterButtonRef}
          type="button"
          onClick={() => navigate('/dashboard')}
          className="welcome-enter-button"
        >
          Enter dashboard
        </button>
      </section>
    </main>
  )
}

export default Welcome
