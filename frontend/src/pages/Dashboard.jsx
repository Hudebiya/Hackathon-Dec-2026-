import {
  Activity,
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Compass,
  FileText,
  Folder,
  MessageCircle,
  Sparkles,
  UsersRound,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardStatCard from '../components/DashboardStatCard.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useAuth } from '../context/useAuth.js'
import { normalizeRole } from '../utils/roles.js'
import {
  dashboardChartData,
  dashboardDonutData,
  dashboardStats,
  quickActions,
  recentActivity,
} from '../data/dashboardData.js'

const dashboardIcons = {
  Activity,
  Check,
  Clock,
  Compass,
  FileText,
  Folder,
  MessageCircle,
  Sparkles,
  UsersRound,
}

function getGreeting(hour) {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function makeSmoothPath(points) {
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`
    const previous = points[index - 1]
    const beforePrevious = points[index - 2] || previous
    const next = points[index + 1] || point
    const span = (point.x - previous.x) / 6
    const controlOne = {
      x: previous.x + span,
      y: previous.y + ((point.y - beforePrevious.y) / 6),
    }
    const controlTwo = {
      x: point.x - span,
      y: point.y - ((next.y - previous.y) / 6),
    }
    return `${path} C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${point.x} ${point.y}`
  }, '')
}

function AreaChart({ period, onPeriodChange }) {
  const [hoveredIndex, setHoveredIndex] = useState(null)
  const series = dashboardChartData[period]
  const points = useMemo(() => {
    const min = Math.min(...series.map((item) => item.value))
    const max = Math.max(...series.map((item) => item.value))
    const range = Math.max(1, max - min)
    return series.map((item, index) => ({
      ...item,
      x: 28 + (index * 644) / Math.max(1, series.length - 1),
      y: 198 - ((item.value - min) / range) * 145,
    }))
  }, [series])
  const linePath = makeSmoothPath(points)
  const areaPath = `${linePath} L ${points[points.length - 1].x} 220 L ${points[0].x} 220 Z`
  const activePoint = hoveredIndex === null ? null : points[hoveredIndex]

  return (
    <div className="dashboard-area-chart">
      <div className="dashboard-chart-controls" role="group" aria-label="Chart time period">
        {['7d', '30d'].map((value) => (
          <button
            type="button"
            className={`dashboard-chart-toggle${period === value ? ' is-active' : ''}`}
            aria-pressed={period === value}
            key={value}
            onClick={() => onPeriodChange(value)}
          >
            {value}
          </button>
        ))}
      </div>
      <div className="dashboard-area-chart-frame">
        <svg
          className="dashboard-area-chart-svg"
          viewBox="0 0 700 260"
          role="group"
          aria-label={`Workspace activity for the last ${period === '7d' ? '7' : '30'} days`}
        >
          <defs>
            <linearGradient id="dashboard-area-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          {[65, 120, 175, 220].map((y) => (
            <line
              key={y}
              x1="28"
              x2="672"
              y1={y}
              y2={y}
              className="dashboard-chart-gridline"
            />
          ))}
          <g className="dashboard-chart-reveal">
            <path d={areaPath} fill="url(#dashboard-area-fill)" />
            <path d={linePath} className="dashboard-chart-line" />
          </g>
          {points.map((point, index) => (
            <circle
              key={point.label}
              cx={point.x}
              cy={point.y}
              r="4"
              className="dashboard-chart-point"
              tabIndex={0}
              role="img"
              aria-label={`${point.label}: ${point.value} activity`}
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
              onFocus={() => setHoveredIndex(index)}
              onBlur={() => setHoveredIndex(null)}
            >
              <title>{`${point.label}: ${point.value} activity`}</title>
            </circle>
          ))}
          {points.map((point) => (
            <text
              key={`${point.label}-axis`}
              x={point.x}
              y="249"
              textAnchor="middle"
              className="dashboard-chart-axis-label"
            >
              {point.label}
            </text>
          ))}
        </svg>
        {activePoint && (
          <div
            className="dashboard-chart-tooltip"
            role="status"
            style={{
              left: `${Math.min(89, Math.max(2, (activePoint.x / 7) - 3))}%`,
              top: `${Math.max(3, (activePoint.y / 2.6) - 14)}%`,
            }}
          >
            <strong>{activePoint.value}</strong>
            <span>{activePoint.label}</span>
          </div>
        )}
      </div>
      <p className="dashboard-chart-caption">
        <span className="dashboard-chart-legend" />
        Workspace activity
      </p>
    </div>
  )
}

function DonutChart() {
  const total = dashboardDonutData.reduce((sum, item) => sum + item.value, 0)
  const segments = dashboardDonutData.map((item, index) => ({
    ...item,
    offset: dashboardDonutData
      .slice(0, index)
      .reduce((sum, previous) => sum + previous.value, 0),
  }))

  return (
    <div className="dashboard-donut-layout">
      <div className="dashboard-donut-wrap">
        <svg className="dashboard-donut-svg" viewBox="0 0 120 120" role="img" aria-label="Work distribution">
          <circle className="dashboard-donut-track" cx="60" cy="60" r="44" />
          <g transform="rotate(-90 60 60)">
            {segments.map((item) => {
              const share = total ? (item.value / total) * 100 : 0
              return (
                <circle
                  key={item.label}
                  cx="60"
                  cy="60"
                  r="44"
                  pathLength="100"
                  stroke={item.color}
                  strokeDasharray={`${share} ${100 - share}`}
                  strokeDashoffset={total ? -(item.offset / total) * 100 : 0}
                  className="dashboard-donut-segment"
                />
              )
            })}
          </g>
        </svg>
        <span className="dashboard-donut-center">
          <strong>{total}%</strong>
          <small>tracked</small>
        </span>
      </div>
      <ul className="dashboard-donut-legend">
        {dashboardDonutData.map((item) => (
          <li key={item.label}>
            <span className="dashboard-donut-key" style={{ '--donut-color': item.color }} />
            <span>{item.label}</span>
            <strong>{item.value}%</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Dashboard() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState('7d')
  const firstName = String(user?.name || user?.username || '').trim().split(/\s+/)[0] || 'there'
  const role = normalizeRole(user?.role)
  const roleLabel = role[0].toUpperCase() + role.slice(1)
  const activityPath = role === 'customer'
    ? '/bookings'
    : role === 'provider'
      ? '/provider/jobs'
      : role === 'admin'
        ? '/admin/bookings'
        : '/dashboard'
  const [greeting] = useState(() => getGreeting(new Date().getHours()))
  const today = useMemo(
    () => new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' }).format(new Date()),
    []
  )

  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), 420)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div className="dashboard-page">
      <section className="dashboard-welcome-banner dashboard-glass-card dashboard-enter" aria-labelledby="dashboard-welcome-title">
        <div className="dashboard-welcome-copy">
          <p className="dashboard-eyebrow">Your workspace</p>
          <h2 id="dashboard-welcome-title">{greeting}, {firstName}</h2>
          <p className="dashboard-muted-copy">A little progress, thoughtfully made. Here’s your workspace at a glance.</p>
          <div className="dashboard-hero-meta">
            <span className="dashboard-role-badge" data-role={role}>
              <Sparkles size={12} aria-hidden="true" />
              {roleLabel}
            </span>
            <span className="dashboard-date-chip">
              <CalendarDays size={14} aria-hidden="true" />
              {today}
            </span>
          </div>
          <div className="dashboard-hero-actions">
            {quickActions.slice(0, 2).map((action, index) => {
              const Icon = dashboardIcons[action.icon]
              return (
                <Link
                  className={`dashboard-hero-button${index ? ' is-secondary' : ''}`}
                  to={action.path}
                  key={action.label}
                >
                  <Icon size={16} aria-hidden="true" />
                  {action.label}
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        </div>
        <UserAvatar
          name={user?.name || user?.username}
          src={user?.avatar}
          className="dashboard-welcome-mark dashboard-welcome-avatar"
        />
      </section>

      <section className="dashboard-enter" style={{ '--enter-index': 1 }} aria-labelledby="dashboard-stats-title">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">A quick overview</p>
            <h2 id="dashboard-stats-title">Your progress</h2>
          </div>
          <span className="dashboard-period-label">
            <Activity size={14} aria-hidden="true" />
            This week
          </span>
        </div>
        <div className="dashboard-stat-grid" aria-busy={loading}>
          {dashboardStats.map((stat, index) => {
            const Icon = dashboardIcons[stat.icon]
            return loading ? (
              <div className="dashboard-stat-card dashboard-glass-card dashboard-stat-skeleton" aria-hidden="true" key={stat.label}>
                <span className="dashboard-skeleton dashboard-skeleton-icon" />
                <span className="dashboard-skeleton admin-stat-skeleton-label" />
                <span className="dashboard-skeleton admin-stat-skeleton-value" />
                <span className="dashboard-skeleton admin-stat-skeleton-note" />
              </div>
            ) : (
              <DashboardStatCard
                key={stat.label}
                icon={Icon}
                label={stat.label}
                value={stat.value}
                note={stat.note}
                trend={stat.trend}
                index={index}
              />
            )
          })}
        </div>
      </section>

      <div className="dashboard-insights-grid">
        <section className="dashboard-content-card dashboard-glass-card dashboard-enter" style={{ '--enter-index': 2 }} aria-labelledby="chart-title">
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-eyebrow">Your rhythm</p>
              <h2 id="chart-title">Activity over time</h2>
            </div>
          </div>
          {loading ? (
            <div className="dashboard-chart-skeleton" role="status" aria-label="Loading activity chart">
              <span className="dashboard-skeleton" />
              <span className="dashboard-skeleton" />
            </div>
          ) : (
            <AreaChart period={period} onPeriodChange={setPeriod} />
          )}
        </section>

        <section className="dashboard-content-card dashboard-glass-card dashboard-enter" style={{ '--enter-index': 3 }} aria-labelledby="focus-title">
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-eyebrow">At a glance</p>
              <h2 id="focus-title">Where time goes</h2>
            </div>
          </div>
          {loading ? (
            <div className="dashboard-donut-skeleton" role="status" aria-label="Loading work distribution">
              <span className="dashboard-skeleton" />
              <span className="dashboard-skeleton" />
            </div>
          ) : (
            <DonutChart />
          )}
        </section>
      </div>

      <section className="dashboard-content-card dashboard-glass-card dashboard-enter" style={{ '--enter-index': 4 }} aria-labelledby="activity-title">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">The latest</p>
            <h2 id="activity-title">Recent activity</h2>
          </div>
          <Link to={activityPath} className="dashboard-text-link">
            View all
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
        {loading ? (
          <div className="dashboard-skeleton-list" role="status" aria-label="Loading recent activity">
            {[0, 1, 2, 3].map((item) => (
              <div className="dashboard-skeleton-row" key={item}>
                <span className="dashboard-skeleton dashboard-skeleton-icon" />
                <span className="dashboard-skeleton-copy">
                  <span className="dashboard-skeleton dashboard-skeleton-title" />
                  <span className="dashboard-skeleton dashboard-skeleton-detail" />
                </span>
                <span className="dashboard-skeleton dashboard-skeleton-time" />
              </div>
            ))}
          </div>
        ) : recentActivity.length ? (
          <ol className="dashboard-activity-list">
            {recentActivity.map((item) => {
              const Icon = dashboardIcons[item.icon]
              return (
                <li className="dashboard-activity-row" data-tone={item.tone} key={item.title}>
                  <span className="dashboard-activity-icon">
                    <Icon size={15} aria-hidden="true" />
                  </span>
                  <span className="dashboard-activity-copy">
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </span>
                  <time>{item.time}</time>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="dashboard-empty-state">Your recent activity will appear here.</p>
        )}
      </section>
    </div>
  )
}

export default Dashboard
