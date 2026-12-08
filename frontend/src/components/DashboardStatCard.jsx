import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

function DashboardStatCard({ icon: Icon, label, value, note, trend, index = 0 }) {
  const cardRef = useRef(null)
  const [isVisible, setIsVisible] = useState(
    () => typeof window === 'undefined' || !('IntersectionObserver' in window)
  )
  const [count, setCount] = useState(0)
  const numericValue = Number(value) || 0

  useEffect(() => {
    const element = cardRef.current
    if (!element || isVisible) return undefined

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true)
        observer.disconnect()
      }
    }, { threshold: 0.25 })

    observer.observe(element)
    return () => observer.disconnect()
  }, [isVisible])

  useEffect(() => {
    if (!isVisible) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const frameId = window.requestAnimationFrame(() => setCount(numericValue))
      return () => window.cancelAnimationFrame(frameId)
    }

    let frameId
    const startedAt = performance.now()
    const duration = 720
    const update = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - ((1 - progress) ** 3)
      setCount(Math.round(numericValue * eased))
      if (progress < 1) frameId = window.requestAnimationFrame(update)
    }
    frameId = window.requestAnimationFrame(update)
    return () => window.cancelAnimationFrame(frameId)
  }, [isVisible, numericValue])

  const hasTrend = Number.isFinite(Number(trend))
  const TrendIcon = Number(trend) < 0 ? ArrowDownRight : ArrowUpRight

  return (
    <article
      ref={cardRef}
      className="dashboard-stat-card dashboard-glass-card dashboard-enter"
      style={{ '--enter-index': index }}
    >
      <span className="dashboard-stat-icon">
        <Icon size={19} aria-hidden="true" />
      </span>
      <div className="dashboard-stat-topline">
        <p className="dashboard-stat-label">{label}</p>
        {hasTrend && (
          <span
            className={`dashboard-trend-badge${Number(trend) < 0 ? ' is-negative' : ''}`}
            aria-label={`${Number(trend) < 0 ? 'Down' : 'Up'} ${Math.abs(Number(trend))} percent`}
          >
            <TrendIcon size={13} aria-hidden="true" />
            {Number(trend) < 0 ? '−' : '+'}{Math.abs(Number(trend))}%
          </span>
        )}
      </div>
      <p className="dashboard-stat-value">
        <span className="dashboard-stat-number" aria-hidden="true">{isVisible ? count : 0}</span>
        <span className="sr-only">{value}</span>
      </p>
      <p className="dashboard-stat-note">{note}</p>
    </article>
  )
}

export default DashboardStatCard
