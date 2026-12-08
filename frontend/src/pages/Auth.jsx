import {
  ArrowDownRight,
  ArrowRight,
  Check,
  Code2,
  LockKeyhole,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import AuthToggle from '../components/auth/AuthToggle.jsx'
import InputField from '../components/auth/InputField.jsx'
import PasswordField from '../components/auth/PasswordField.jsx'
import PasswordStrength from '../components/auth/PasswordStrength.jsx'
import { useToast } from '../components/toast/useToast.js'
import api from '../api/axios.js'
import brand, { floatingCards, roles, taglines } from '../config/brand.js'

const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'
const visibleRoles = roles.filter((role) => role.label.trim())
const floatingCardIcons = { Sparkles, UsersRound, Trophy }

function getRoleValue(role) {
  return role.key.trim() || role.label.trim().toLowerCase().replace(/\s+/g, '-')
}

function getRoleIcon(roleKey) {
  if (roleKey === 'admin') return ShieldCheck
  if (roleKey === 'customer') return UserRound
  if (roleKey === 'provider') return ShieldCheck
  return Sparkles
}

function getInitialTheme() {
  const savedTheme = window.localStorage.getItem('portal-theme')
  if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

const initialValues = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  rememberMe: false,
  acceptedTerms: false,
}

const features = [
  { icon: Code2, title: 'Build something real', detail: 'Turn bold ideas into working demos.' },
  { icon: UsersRound, title: 'Find your people', detail: 'Meet collaborators who think big.' },
  { icon: Trophy, title: 'Make your mark', detail: 'Showcase your work to the world.' },
]

const defaultLogin = async (data) => {
  console.log('Login:', data)
  // TODO: Replace this placeholder with your backend API call (axios).
}

const defaultSignup = async (data) => {
  console.log('Signup:', data)
  // TODO: Replace this placeholder with your backend API call (axios).
}

function Wordmark({ compact = false }) {
  return (
    <span
      className={`bg-gradient-to-r from-[var(--wordmark-start)] to-[var(--wordmark-end)] bg-clip-text font-[var(--font-display)] font-bold tracking-[-0.065em] text-transparent ${
        compact ? 'text-xl' : 'text-2xl'
      }`}
    >
      {brand.name}
    </span>
  )
}

function Auth({ onLogin = defaultLogin, onSignup = defaultSignup, onSuccess = () => {} }) {
  const toast = useToast()
  const [mode, setMode] = useState('login')
  const [theme, setTheme] = useState(getInitialTheme)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  const [taglineIndex, setTaglineIndex] = useState(0)
  const [values, setValues] = useState(initialValues)
  const [selectedRole, setSelectedRole] = useState('customer')
  const [selectedLoginRole, setSelectedLoginRole] = useState('')
  const [errors, setErrors] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('error') !== 'google_failed') return {}
    return { form: params.get('reason') || 'Google sign-in failed. Please try again.' }
  })
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [notice, setNotice] = useState('')
  const cardRef = useRef(null)
  const fieldsGroupRef = useRef(null)
  const introductionRef = useRef(null)
  const roleGroupRef = useRef(null)
  const roleChipRefs = useRef([])
  const [roleIndicator, setRoleIndicator] = useState(null)

  useEffect(() => {
    document.title = `${brand.name} — ${mode === 'login' ? 'Log in' : 'Create account'}`
  }, [mode])

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('error') !== 'google_failed') return

    toast.error(
      `Google sign-in failed: ${url.searchParams.get('reason') || 'Please try again.'}`
    )
    url.searchParams.delete('error')
    url.searchParams.delete('reason')
    const remainingQuery = url.searchParams.toString()
    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${url.hash}`
    )
  }, [toast])

  useEffect(() => {
    window.localStorage.setItem('portal-theme', theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updateMotionPreference = (event) => setPrefersReducedMotion(event.matches)
    motionPreference.addEventListener('change', updateMotionPreference)
    return () => motionPreference.removeEventListener('change', updateMotionPreference)
  }, [])

  useEffect(() => {
    if (prefersReducedMotion || taglines.length < 2) return undefined
    const interval = window.setInterval(() => {
      setTaglineIndex((current) => (current + 1) % taglines.length)
    }, 3000)
    return () => window.clearInterval(interval)
  }, [prefersReducedMotion])

  useEffect(() => {
    if (!success) return undefined
    const timer = window.setTimeout(() => {
      setSuccess(false)
      onSuccess()
    }, 1100)
    return () => window.clearTimeout(timer)
  }, [success, onSuccess])

  useEffect(() => {
    const card = cardRef.current
    const tiltLayer = card?.querySelector('.auth-card-tilt-layer')
    if (
      !card ||
      !tiltLayer ||
      prefersReducedMotion ||
      !window.matchMedia('(pointer: fine)').matches
    ) {
      return undefined
    }

    let frame = 0
    let pointerX = 0
    let pointerY = 0
    let pointerIsDown = false

    const resetTilt = () => {
      tiltLayer.style.removeProperty('will-change')
      tiltLayer.style.setProperty('--tilt-x', '0deg')
      tiltLayer.style.setProperty('--tilt-y', '0deg')
    }

    const resetCard = () => {
      if (frame) window.cancelAnimationFrame(frame)
      frame = 0
      pointerIsDown = false
      resetTilt()
      card.style.setProperty('--mx', '50%')
      card.style.setProperty('--my', '50%')
      card.style.setProperty('--spotlight-opacity', '0')
    }

    const moveSpotlight = (event) => {
      if (event.pointerType !== 'mouse') return
      pointerX = event.clientX
      pointerY = event.clientY
      if (frame) return

      frame = window.requestAnimationFrame(() => {
        frame = 0
        const bounds = card.getBoundingClientRect()
        const x = pointerX - bounds.left
        const y = pointerY - bounds.top
        const normalizedX = x / (bounds.width || 1) - 0.5
        const normalizedY = y / (bounds.height || 1) - 0.5

        card.style.setProperty('--mx', `${x}px`)
        card.style.setProperty('--my', `${y}px`)
        card.style.setProperty('--spotlight-opacity', '1')

        if (pointerIsDown || card.matches(':focus-within, :active')) {
          resetTilt()
          return
        }

        const tiltX = `${normalizedX * 6}deg`
        const tiltY = `${normalizedY * -6}deg`
        if (
          tiltLayer.style.getPropertyValue('--tilt-x') !== tiltX ||
          tiltLayer.style.getPropertyValue('--tilt-y') !== tiltY
        ) {
          tiltLayer.style.willChange = 'transform'
          tiltLayer.style.setProperty('--tilt-x', tiltX)
          tiltLayer.style.setProperty('--tilt-y', tiltY)
        }
      })
    }

    const handlePointerDown = () => {
      pointerIsDown = true
      resetTilt()
    }

    const pauseTilt = () => resetTilt()

    const resumeTilt = () => {
      pointerIsDown = false
    }

    const clearWillChange = (event) => {
      if (event.propertyName === 'transform') {
        tiltLayer.style.removeProperty('will-change')
      }
    }

    card.addEventListener('pointermove', moveSpotlight, { passive: true })
    card.addEventListener('pointerleave', resetCard)
    card.addEventListener('pointerdown', handlePointerDown)
    card.addEventListener('pointerup', resumeTilt)
    card.addEventListener('pointercancel', resumeTilt)
    card.addEventListener('focusin', pauseTilt)
    tiltLayer.addEventListener('transitionend', clearWillChange)
    return () => {
      card.removeEventListener('pointermove', moveSpotlight)
      card.removeEventListener('pointerleave', resetCard)
      card.removeEventListener('pointerdown', handlePointerDown)
      card.removeEventListener('pointerup', resumeTilt)
      card.removeEventListener('pointercancel', resumeTilt)
      card.removeEventListener('focusin', pauseTilt)
      tiltLayer.removeEventListener('transitionend', clearWillChange)
      resetCard()
    }
  }, [prefersReducedMotion])

  useEffect(() => {
    const panel = introductionRef.current
    if (!panel || prefersReducedMotion || !window.matchMedia('(pointer: fine)').matches) {
      return undefined
    }

    const cards = panel.querySelectorAll('[data-floating-parallax]')
    if (!cards.length) return undefined

    let frame = 0
    let pointerX = 0
    let pointerY = 0

    const resetParallax = () => {
      if (frame) window.cancelAnimationFrame(frame)
      frame = 0
      cards.forEach((card) => {
        card.style.setProperty('--parallax-x', '0px')
        card.style.setProperty('--parallax-y', '0px')
      })
    }

    const moveCards = (event) => {
      if (event.pointerType !== 'mouse') return
      pointerX = event.clientX
      pointerY = event.clientY
      if (frame) return

      frame = window.requestAnimationFrame(() => {
        frame = 0
        const bounds = panel.getBoundingClientRect()
        const x = (pointerX - bounds.left) / (bounds.width || 1) - 0.5
        const y = (pointerY - bounds.top) / (bounds.height || 1) - 0.5
        cards.forEach((card, index) => {
          const depth = index + 1
          card.style.setProperty('--parallax-x', `${x * depth * 3}px`)
          card.style.setProperty('--parallax-y', `${y * depth * 2}px`)
        })
      })
    }

    panel.addEventListener('pointermove', moveCards, { passive: true })
    panel.addEventListener('pointerleave', resetParallax)
    return () => {
      panel.removeEventListener('pointermove', moveCards)
      panel.removeEventListener('pointerleave', resetParallax)
      resetParallax()
    }
  }, [prefersReducedMotion])

  const isSignup = mode === 'signup'
  const roleOptions = isSignup
    ? visibleRoles.filter((role) => role.key === 'customer' || role.key === 'provider')
    : visibleRoles
  const hasRoleGroup = (isSignup || demoMode) && roleOptions.length > 0
  const fieldsOffset = Number(hasRoleGroup)
  const fullNameFieldIndex = fieldsOffset
  const emailFieldIndex = fieldsOffset + Number(isSignup)
  const passwordFieldIndex = emailFieldIndex + 1
  const extraFieldIndex = passwordFieldIndex + 1
  const termsFieldIndex = extraFieldIndex + 1
  const selectedChipIndex = roleOptions.findIndex((role) => {
    const roleValue = getRoleValue(role)
    return isSignup ? selectedRole === roleValue : selectedLoginRole === roleValue
  })

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const group = roleGroupRef.current
      const chip = roleChipRefs.current[selectedChipIndex]
      if (!group || !chip || selectedChipIndex < 0) {
        setRoleIndicator(null)
        return
      }

      const groupBounds = group.getBoundingClientRect()
      const chipBounds = chip.getBoundingClientRect()
      setRoleIndicator({
        left: chipBounds.left - groupBounds.left + group.scrollLeft,
        top: chipBounds.top - groupBounds.top + group.scrollTop,
        width: chipBounds.width,
        height: chipBounds.height,
      })
    }

    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [selectedChipIndex])

  const updateValue = (event) => {
    const { name, value, checked, type } = event.target
    setValues((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }))
    setErrors((current) => ({ ...current, [name]: '', form: '' }))
    setNotice('')
    setSuccess(false)
  }

  const changeMode = (nextMode) => {
    setMode(nextMode)
    setErrors({})
    setNotice('')
    setSuccess(false)
  }

  const selectLoginRole = (role) => {
    setSelectedLoginRole(getRoleValue(role))
    setValues((current) => ({ ...current, email: role.email, password: role.password }))
    setErrors((current) => ({ ...current, email: '', password: '', form: '' }))
    setNotice('')
    setSuccess(false)
  }

  const validate = () => {
    const nextErrors = {}
    const email = values.email.trim()

    if (isSignup && !values.fullName.trim()) {
      nextErrors.fullName = 'Please enter your full name.'
    }
    if (!email) {
      nextErrors.email = 'Please enter your email address.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Enter a valid email address.'
    }
    if (!values.password) {
      nextErrors.password = 'Please enter your password.'
    } else if (values.password.length < 8) {
      nextErrors.password = 'Use at least 8 characters.'
    }
    if (isSignup && values.password !== values.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.'
    }
    if (isSignup && !values.acceptedTerms) {
      nextErrors.acceptedTerms = 'Please accept the terms to continue.'
    }

    return nextErrors
  }

  const shakeFields = () => {
    const fieldsGroup = fieldsGroupRef.current
    if (!fieldsGroup) return
    fieldsGroup.classList.remove('auth-fields-shake')
    void fieldsGroup.offsetWidth
    fieldsGroup.classList.add('auth-fields-shake')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setNotice('')
    const validationErrors = validate()
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) {
      const firstValidationError = Object.values(validationErrors)[0]
      toast.error(firstValidationError)
      shakeFields()
      return
    }

    setLoading(true)
    try {
      if (isSignup) {
        const signupResult = await onSignup({
          username: values.fullName.trim(),
          email: values.email.trim(),
          password: values.password,
          role: selectedRole,
        })
        const responseRole = signupResult?.user?.role ?? signupResult?.data?.user?.role
        if (typeof responseRole === 'string') setSelectedRole(responseRole)
        toast.success('Your account was created successfully.')
      } else {
        await onLogin({
          email: values.email.trim(),
          password: values.password,
          rememberMe: values.rememberMe,
        })
        toast.success('Welcome back.')
      }
      setSuccess(true)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.'
      toast.error(`${isSignup ? 'Sign-up' : 'Login'} failed: ${message}`)
      setErrors({
        form: message,
      })
      shakeFields()
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = () => {
    setNotice('Password reset can be connected to your backend here.')
  }

  const handleGoogleSignIn = () => {
    setGoogleLoading(true)
    window.location.href = api.getUri({ url: '/auth/google' })
  }

  return (
    <main data-theme={theme} className="auth-scene relative min-h-screen overflow-hidden">
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1440px] grid-cols-1 lg:grid-cols-2">
        <section
          ref={introductionRef}
          aria-label={`${brand.name} introduction`}
          className="relative flex flex-col justify-between overflow-hidden px-6 pb-5 pt-5 sm:px-10 lg:min-h-screen lg:px-[clamp(3rem,8vw,8rem)] lg:py-12"
        >
          <div className="relative z-10 flex items-center justify-between">
            <a href="#home" aria-label={`${brand.name} home`} className="inline-flex items-center">
              <Wordmark />
            </a>
            <span className="hidden items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/60 px-3 py-1.5 text-xs text-[var(--text-muted)] sm:inline-flex lg:hidden">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              Hackathon portal
            </span>
          </div>

          <div className="relative z-10 hidden max-w-xl lg:block">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)]/50 px-3.5 py-2 text-xs font-medium text-[var(--text-muted)] backdrop-blur">
              <Sparkles size={14} className="text-[var(--accent)]" aria-hidden="true" />
              YOUR NEXT BIG IDEA STARTS HERE
            </div>
            <h2 className="font-[var(--font-display)] text-5xl font-semibold leading-[1.08] tracking-[-0.055em] text-[var(--text)] xl:text-6xl">
              Make room
              <br />
              for the <span className="text-[var(--accent-foreground)]">what if.</span>
            </h2>
            <p className="mt-6 max-w-md text-base leading-7 text-[var(--text-muted)]">
              <span key={taglineIndex} className="tagline-enter block">
                {taglines[taglineIndex] || brand.tagline}
              </span>
              <span className="mt-2 block text-sm">
                Find your team, ship your idea, and make something worth talking about.
              </span>
            </p>

            <ul className="mt-12 space-y-5">
              {features.map(({ icon: Icon, title, detail }, index) => (
                <li key={title} className="flex items-start gap-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface)]/70 text-[var(--accent)]">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="pt-0.5">
                    <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">{detail}</p>
                  </div>
                  {index === 0 && (
                    <ArrowDownRight
                      size={16}
                      className="ml-auto mt-3 text-[var(--primary)]"
                      aria-hidden="true"
                    />
                  )}
                </li>
              ))}
            </ul>

            <div className="floating-cards mt-9 hidden grid-cols-3 gap-3 lg:grid">
              {floatingCards.map((card, index) => {
                const Icon = floatingCardIcons[card.icon] || Sparkles
                return (
                  <article
                    key={`${card.icon}-${card.title}`}
                    className="floating-card"
                    style={{
                      '--float-duration': `${7 + index * 1.4}s`,
                      '--float-delay': `${index * -1.1}s`,
                    }}
                  >
                    <div
                      data-floating-parallax
                      className="floating-card-parallax flex min-h-24 flex-col justify-between rounded-xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_72%,transparent)] p-3 shadow-[0_12px_30px_color-mix(in_srgb,var(--primary)_8%,transparent)] backdrop-blur-xl"
                    >
                      <Icon size={16} className="text-[var(--accent-foreground)]" aria-hidden="true" />
                      <div className="mt-3">
                        <h3 className="text-xs font-semibold text-[var(--text)]">{card.title}</h3>
                        <p className="mt-1 text-[10px] leading-4 text-[var(--text-muted)]">
                          {card.subtitle}
                        </p>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>

          <p className="relative z-10 hidden text-xs text-[var(--text-muted)] lg:block">
            Built for curious minds and brave makers.
          </p>
        </section>

        <section className="relative flex items-center justify-center px-4 pb-8 pt-3 sm:px-8 sm:pb-12 lg:px-12 lg:py-12">
          <div className="auth-card-perspective card-enter w-full max-w-[470px]">
            <div ref={cardRef} className="auth-card-shell">
              <div className="auth-card-backdrop" aria-hidden="true" />
              <div className="auth-card-tilt-layer" aria-hidden="true" />
              <div className="auth-card-surface rounded-[calc(1rem-1px)] p-5 sm:p-8 lg:p-9">
                <div className="auth-card-content">
            <div className="mb-8 flex items-center justify-between">
              <a href="#home" aria-label={`${brand.name} home`} className="inline-flex items-center">
                <Wordmark compact />
              </a>
              <button
                type="button"
                onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition hover:border-[var(--primary)] hover:text-[var(--text)]"
              >
                {theme === 'dark' ? (
                  <Sun size={17} aria-hidden="true" />
                ) : (
                  <Moon size={17} aria-hidden="true" />
                )}
              </button>
            </div>

            <AuthToggle mode={mode} onChange={changeMode} />

            <div
              key={mode}
              id="auth-form-panel"
              role="tabpanel"
              aria-labelledby={`${mode}-tab`}
              className="pt-7"
            >
              <div className="mb-6">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-foreground)]">
                  <Sparkles size={13} aria-hidden="true" />
                  {isSignup ? 'Join the community' : 'Welcome back'}
                </p>
                <h1 className="font-[var(--font-display)] text-3xl font-semibold tracking-[-0.045em] text-[var(--text)]">
                  {isSignup ? 'Create your account' : 'Pick up where you left off.'}
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  {isSignup
                    ? 'A great build starts with one small step.'
                    : 'Your next big idea is waiting.'}
                </p>
              </div>

              <form noValidate onSubmit={handleSubmit} className="space-y-4">
                <div ref={fieldsGroupRef} className="auth-fields-group space-y-4">
                {hasRoleGroup && (
                  <div
                    ref={roleGroupRef}
                    className="tab-field-enter relative flex flex-wrap gap-2"
                    style={{ '--field-index': 0 }}
                    role={isSignup ? 'group' : undefined}
                    aria-label={isSignup ? 'Choose a signup role' : 'Demo login accounts'}
                  >
                    {isSignup && (
                      <span className="w-full text-xs font-semibold text-[var(--text-muted)]">
                        I am a
                      </span>
                    )}
                    {roleIndicator && (
                      <span
                        aria-hidden="true"
                        className="role-chip-indicator"
                        style={roleIndicator}
                      />
                    )}
                    {roleOptions.map((role, index) => {
                      const roleValue = getRoleValue(role)
                      const Icon = getRoleIcon(roleValue)
                      const selected = isSignup
                        ? selectedRole === roleValue
                        : selectedLoginRole === roleValue

                      return (
                        isSignup ? (
                          <label
                            key={`${roleValue}-${index}`}
                            ref={(element) => {
                              roleChipRefs.current[index] = element
                            }}
                            className={`relative z-10 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-transparent px-3.5 py-2 text-xs font-semibold transition-colors duration-200 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent-foreground)] ${
                              selected
                                ? 'text-[var(--on-primary)]'
                                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            <input
                              type="radio"
                              name="role"
                              value={roleValue}
                              checked={selectedRole === roleValue}
                              onChange={() => {
                                setSelectedRole(roleValue)
                                setSuccess(false)
                              }}
                              className="sr-only"
                            />
                            <Icon size={15} aria-hidden="true" />
                            {role.label}
                          </label>
                        ) : (
                        <button
                          key={`${roleValue}-${index}`}
                          ref={(element) => {
                            roleChipRefs.current[index] = element
                          }}
                          type="button"
                          aria-label={isSignup ? `Choose ${role.label} role` : `Fill ${role.label} demo credentials`}
                          aria-pressed={selected}
                          onClick={() => {
                            if (isSignup) {
                              setSelectedRole(roleValue)
                              setSuccess(false)
                            }
                            else selectLoginRole(role)
                          }}
                          className={`relative z-10 inline-flex min-h-10 items-center gap-2 rounded-full border border-transparent px-3.5 py-2 text-xs font-semibold transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-foreground)] ${
                            selected
                              ? 'text-[var(--on-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          <Icon size={15} aria-hidden="true" />
                          {role.label}
                        </button>
                        )
                      )
                    })}
                  </div>
                )}

                {isSignup && (
                  <div
                    className="tab-field-enter"
                    style={{ '--field-index': fullNameFieldIndex }}
                  >
                    <InputField
                      id="fullName"
                      label="Full name"
                      icon={UserRound}
                      value={values.fullName}
                      onChange={updateValue}
                      autoComplete="name"
                      error={errors.fullName}
                      isValid={Boolean(values.fullName.trim())}
                    />
                  </div>
                )}

                <div
                  className="tab-field-enter"
                  style={{ '--field-index': emailFieldIndex }}
                >
                  <InputField
                    id="email"
                    label="Email address"
                    type="email"
                    icon={Mail}
                    value={values.email}
                    onChange={updateValue}
                    autoComplete="email"
                    error={errors.email}
                    isValid={/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())}
                  />
                </div>

                <div
                  className="tab-field-enter space-y-3"
                  style={{ '--field-index': passwordFieldIndex }}
                >
                  <PasswordField
                    id="password"
                    label="Password"
                    value={values.password}
                    onChange={updateValue}
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    error={errors.password}
                    isValid={values.password.length >= 8}
                  />
                  {isSignup && <PasswordStrength password={values.password} />}
                </div>

                {isSignup ? (
                  <>
                    <div
                      className="tab-field-enter"
                      style={{ '--field-index': extraFieldIndex }}
                    >
                      <PasswordField
                        id="confirmPassword"
                        label="Confirm password"
                        value={values.confirmPassword}
                        onChange={updateValue}
                        autoComplete="new-password"
                        error={errors.confirmPassword}
                        isValid={
                          Boolean(values.confirmPassword) &&
                          values.password === values.confirmPassword
                        }
                      />
                    </div>
                    <div
                      className="tab-field-enter space-y-1"
                      style={{ '--field-index': termsFieldIndex }}
                    >
                      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-[var(--text-muted)]">
                        <input
                          type="checkbox"
                          name="acceptedTerms"
                          checked={values.acceptedTerms}
                          onChange={updateValue}
                          aria-invalid={Boolean(errors.acceptedTerms)}
                          aria-describedby={errors.acceptedTerms ? 'terms-error' : undefined}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
                        />
                        <span>
                          I agree to the <a href="#terms" className="font-semibold text-[var(--text)] underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--accent-foreground)]">Terms of Service</a> and{' '}
                          <a href="#privacy" className="font-semibold text-[var(--text)] underline decoration-[var(--border)] underline-offset-2 hover:text-[var(--accent-foreground)]">Privacy Policy</a>.
                        </span>
                      </label>
                      {errors.acceptedTerms && (
                        <p id="terms-error" role="alert" className="pl-6 text-xs text-[var(--danger)]">
                          {errors.acceptedTerms}
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div
                    className="tab-field-enter flex items-center justify-between gap-3 text-xs"
                    style={{ '--field-index': extraFieldIndex }}
                  >
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--text-muted)]">
                      <input
                        type="checkbox"
                        name="rememberMe"
                        checked={values.rememberMe}
                        onChange={updateValue}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      Remember me
                    </label>
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="font-semibold text-[var(--accent-foreground)] transition hover:text-[var(--text)]"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
                </div>

                {notice && (
                  <p role="status" className="text-xs text-[var(--text-muted)]">
                    {notice}
                  </p>
                )}
                {errors.form && (
                  <p role="alert" className="rounded-lg bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-xs text-[var(--danger)]">
                    {errors.form}
                  </p>
                )}

                {success && (
                  <p role="status" className="flex items-center justify-center gap-2 text-sm font-semibold text-[var(--success)]">
                    <Check size={17} className="success-check" aria-hidden="true" />
                    {isSignup ? 'Your account is ready.' : 'Welcome back.'}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading || success}
                  className="auth-submit group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--primary)] to-[var(--primary-dark)] px-4 text-sm font-bold text-[var(--on-primary)] shadow-[0_8px_24px_color-mix(in_srgb,var(--primary)_30%,transparent)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_30px_color-mix(in_srgb,var(--primary)_42%,transparent)] disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
                >
                  <span className="relative z-10 inline-flex items-center justify-center gap-2">
                    {loading ? (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
                        />
                        {isSignup ? 'Creating account…' : 'Logging in…'}
                      </>
                    ) : success ? (
                      <>
                        <Check size={17} aria-hidden="true" />
                        Success
                      </>
                    ) : (
                      <>
                        {isSignup ? 'Create account' : 'Log in'}
                        <ArrowRight
                          size={16}
                          className="transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </span>
                </button>
              </form>

              <div className="my-5 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-[var(--border)]" />
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  or continue with
                </span>
                <span className="h-px flex-1 bg-[var(--border)]" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading}
                aria-busy={googleLoading}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-[var(--text-muted)] disabled:cursor-wait"
              >
                <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full border border-[var(--border)] text-xs font-bold">
                  G
                </span>
                {googleLoading ? (
                  <>
                    Redirecting…
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent"
                    />
                  </>
                ) : (
                  'Continue with Google'
                )}
              </button>

              <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
                {isSignup ? 'Already have an account?' : 'New to the community?'}{' '}
                <button
                  type="button"
                  onClick={() => changeMode(isSignup ? 'login' : 'signup')}
                  className="font-bold text-[var(--accent-foreground)] transition hover:text-[var(--text)]"
                >
                  {isSignup ? 'Log in' : 'Create an account'}
                </button>
              </p>
            </div>

            <div className="mt-7 flex items-center justify-center gap-1.5 text-[10px] text-[var(--text-muted)]">
              <LockKeyhole size={12} aria-hidden="true" />
              Secure sign-in · Encrypted session
            </div>
          </div>
              </div>
              </div>
          </div>
        </section>
      </div>
    </main>
  )
}

export default Auth
