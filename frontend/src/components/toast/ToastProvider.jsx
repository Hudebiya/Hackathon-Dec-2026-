import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faCircleCheck,
  faCircleInfo,
  faCircleXmark,
  faTriangleExclamation,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { ToastContext } from './useToast.js'
import './ToastProvider.css'

const DEFAULT_DURATION = 4000
const MAX_TOASTS = 4

const toastIcons = {
  success: faCircleCheck,
  error: faCircleXmark,
  warning: faTriangleExclamation,
  info: faCircleInfo,
}

function ToastItem({ item, onDismiss }) {
  const [paused, setPaused] = useState(false)
  const remainingRef = useRef(item.duration)
  const startedAtRef = useRef(0)
  const timerRef = useRef(null)
  const hoveringRef = useRef(false)
  const focusedRef = useRef(false)

  const startTimer = useCallback(() => {
    if (timerRef.current !== null) return
    startedAtRef.current = Date.now()
    timerRef.current = window.setTimeout(() => onDismiss(item.id), remainingRef.current)
  }, [item.id, onDismiss])

  const pauseTimer = useCallback(() => {
    if (timerRef.current === null) return
    window.clearTimeout(timerRef.current)
    timerRef.current = null
    remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current))
    setPaused(true)
  }, [])

  const resumeTimer = useCallback(() => {
    setPaused(false)
    startTimer()
  }, [startTimer])

  useEffect(() => {
    startTimer()
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [startTimer])

  const handleMouseEnter = () => {
    hoveringRef.current = true
    pauseTimer()
  }

  const handleMouseLeave = () => {
    hoveringRef.current = false
    if (!focusedRef.current) resumeTimer()
  }

  const handleFocus = () => {
    focusedRef.current = true
    pauseTimer()
  }

  const handleBlur = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    focusedRef.current = false
    if (!hoveringRef.current) resumeTimer()
  }

  return (
    <section
      className={`toast-card${paused ? ' is-paused' : ''}`}
      data-type={item.type}
      role={item.type === 'error' ? 'alert' : 'status'}
      aria-live={item.type === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
      style={{ '--toast-duration': `${item.duration}ms` }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={handleFocus}
      onBlurCapture={handleBlur}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          onDismiss(item.id)
        }
      }}
    >
      <FontAwesomeIcon className="toast-icon" icon={toastIcons[item.type]} aria-hidden="true" />
      <p className="toast-message">{item.message}</p>
      <button
        className="toast-close"
        type="button"
        aria-label="Dismiss notification"
        aria-keyshortcuts="Escape"
        onClick={() => onDismiss(item.id)}
      >
        <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
      </button>
      <span className="toast-progress" aria-hidden="true" />
    </section>
  )
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextIdRef = useRef(0)

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const addToast = useCallback((type, message, options = {}) => {
    const text = String(message ?? '').trim()
    if (!text) return
    const duration = Number.isFinite(options?.duration)
      ? Math.max(1000, options.duration)
      : DEFAULT_DURATION
    const item = { id: ++nextIdRef.current, type, message: text, duration }
    setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), item])
  }, [])

  const toast = useMemo(
    () => ({
      success: (message, options) => addToast('success', message, options),
      error: (message, options) => addToast('error', message, options),
      warning: (message, options) => addToast('warning', message, options),
      info: (message, options) => addToast('info', message, options),
    }),
    [addToast]
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-stack" role="region" aria-label="Notifications">
        {toasts.map((item) => (
          <ToastItem key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}
