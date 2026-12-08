import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

function AuthCallback() {
  const { loginWithToken } = useAuth()
  const navigate = useNavigate()
  const tokenRef = useRef(new URLSearchParams(window.location.hash.slice(1)).get('token'))
  const signInRef = useRef(null)

  useEffect(() => {
    let active = true

    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${window.location.search}`
    )

    if (!signInRef.current) {
      signInRef.current = loginWithToken(tokenRef.current)
    }

    signInRef.current.then(
      () => {
        if (active) navigate('/welcome', { replace: true })
      },
      (error) => {
        if (!active) return
        const reason = error?.message || 'Unable to complete Google sign-in.'
        console.warn('Google sign-in failed:', reason)
        navigate(`/?error=google_failed&reason=${encodeURIComponent(reason)}`, { replace: true })
      }
    )

    return () => {
      active = false
    }
  }, [loginWithToken, navigate])

  return (
    <main className="welcome-scene">
      <section className="welcome-card" role="status" aria-live="polite">
        <span
          aria-hidden="true"
          className="mx-auto mb-4 block h-8 w-8 animate-spin rounded-full border-[3px] border-[var(--primary)] border-r-transparent"
        />
        <p className="text-sm text-[var(--text-muted)]">Signing you in with Google...</p>
      </section>
    </main>
  )
}

export default AuthCallback
