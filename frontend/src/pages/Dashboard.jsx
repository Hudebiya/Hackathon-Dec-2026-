import {
  Activity,
  ArrowRight,
  Briefcase,
  CalendarDays,
  Check,
  ClipboardList,
  Clock,
  Compass,
  FileText,
  Folder,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios.js'
import DashboardStatCard from '../components/DashboardStatCard.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useAuth } from '../context/useAuth.js'
import { useSocket } from '../context/useSocket.js'
import { formatCurrency, formatDateTime, getStatusToneStyle, normalizeRole } from '../utils/roles.js'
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

const ACTIVE_BOOKING_STATUSES = new Set(['Requested', 'Accepted', 'On the way', 'In Progress'])
const ASSIGNED_ACTIVE_STATUSES = new Set(['Accepted', 'On the way', 'In Progress'])

function getEntityId(value) {
  if (!value) return ''
  if (typeof value !== 'object') return String(value)
  return String(value.id || value._id || value.user?.id || value.user?._id || '')
}

function getBookingTone(status) {
  if (status === 'Completed') return 'success'
  if (status === 'Cancelled') return 'warning'
  if (status === 'Accepted' || status === 'On the way' || status === 'In Progress') return 'accent'
  return 'primary'
}

function buildBookingChartSeries(bookings, period) {
  const days = period === '30d' ? 4 : 7
  const now = new Date()

  if (period === '30d') {
    return Array.from({ length: days }, (_, index) => {
      const bucketEnd = new Date(now)
      bucketEnd.setDate(now.getDate() - (days - 1 - index) * 7)
      bucketEnd.setHours(23, 59, 59, 999)
      const bucketStart = new Date(bucketEnd)
      bucketStart.setDate(bucketEnd.getDate() - 6)
      bucketStart.setHours(0, 0, 0, 0)
      const value = bookings.filter((item) => {
        const created = new Date(item.createdAt || item.scheduledAt)
        return !Number.isNaN(created.getTime()) && created >= bucketStart && created <= bucketEnd
      }).length
      return { label: `Wk ${index + 1}`, value }
    })
  }

  return Array.from({ length: days }, (_, index) => {
    const day = new Date(now)
    day.setDate(now.getDate() - (days - 1 - index))
    const key = day.toISOString().slice(0, 10)
    const label = new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(day)
    const value = bookings.filter((item) => {
      const created = new Date(item.createdAt || item.scheduledAt)
      return !Number.isNaN(created.getTime()) && created.toISOString().slice(0, 10) === key
    }).length
    return { label, value }
  })
}

function AreaChart({ period, onPeriodChange, data }) {
  const [hoveredIndex, setHoveredIndex] = useState(null)
  const series = data || dashboardChartData[period]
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

function DonutChart({ data, unit = '%', centerLabel = 'tracked' }) {
  const items = data || dashboardDonutData
  const total = items.reduce((sum, item) => sum + item.value, 0)
  const segments = items.map((item, index) => ({
    ...item,
    offset: items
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
          <strong>{total}{unit}</strong>
          <small>{centerLabel}</small>
        </span>
      </div>
      <ul className="dashboard-donut-legend">
        {items.map((item) => (
          <li key={item.label}>
            <span className="dashboard-donut-key" style={{ '--donut-color': item.color }} />
            <span>{item.label}</span>
            <strong>{item.value}{unit}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Dashboard() {
  const { user } = useAuth()
  const { lastBookingEvent, lastStatusEvent } = useSocket()
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState('7d')
  const [walletBalance, setWalletBalance] = useState(0)
  const [bookings, setBookings] = useState([])
  const [bookingsTotal, setBookingsTotal] = useState(0)
  const [providerProfile, setProviderProfile] = useState(null)
  const [loadError, setLoadError] = useState('')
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
    if (role === 'admin') {
      const timer = window.setTimeout(() => setLoading(false), 420)
      return () => window.clearTimeout(timer)
    }

    let active = true

    if (role === 'customer') {
      Promise.all([
        api.get('/wallet'),
        api.get('/bookings', { params: { limit: 50 } }),
      ])
        .then(([walletRes, bookingsRes]) => {
          if (!active) return
          setWalletBalance(Number(walletRes.data?.walletBalance) || 0)
          const list = bookingsRes.data?.bookings || []
          setBookings(list)
          setBookingsTotal(bookingsRes.data?.total ?? list.length)
          setLoadError('')
        })
        .catch((err) => {
          if (!active) return
          setLoadError(err.response?.data?.message || 'Unable to load dashboard summary.')
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    } else if (role === 'provider') {
      Promise.all([
        api.get('/providers/me'),
        api.get('/bookings', { params: { limit: 50 } }),
      ])
        .then(([meRes, bookingsRes]) => {
          if (!active) return
          setProviderProfile(meRes.data?.provider || null)
          const list = bookingsRes.data?.bookings || []
          setBookings(list)
          setBookingsTotal(bookingsRes.data?.total ?? list.length)
          setLoadError('')
        })
        .catch((err) => {
          if (!active) return
          setLoadError(err.response?.data?.message || 'Unable to load provider summary.')
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }

    return () => {
      active = false
    }
  }, [role, lastBookingEvent, lastStatusEvent])

  const currentProviderId = getEntityId(user) || getEntityId(providerProfile?.user)
  const providerOpenRequests = useMemo(
    () => bookings.filter((item) => item.status === 'Requested' && !item.provider),
    [bookings]
  )
  const providerMyJobs = useMemo(
    () => bookings.filter((item) => {
      const providerId = getEntityId(item.provider)
      return providerId && currentProviderId && providerId === currentProviderId
    }),
    [bookings, currentProviderId]
  )

  const customerActiveCount = useMemo(
    () => bookings.filter((item) => ACTIVE_BOOKING_STATUSES.has(item.status)).length,
    [bookings]
  )
  const customerCompletedCount = useMemo(
    () => bookings.filter((item) => item.status === 'Completed').length,
    [bookings]
  )

  const providerActiveCount = useMemo(
    () => providerMyJobs.filter((item) => ASSIGNED_ACTIVE_STATUSES.has(item.status)).length,
    [providerMyJobs]
  )
  const providerCompletedCount = useMemo(
    () => providerMyJobs.filter((item) => item.status === 'Completed').length,
    [providerMyJobs]
  )

  const roleStatCards = useMemo(() => {
    if (role === 'customer') {
      return [
        {
          label: 'Wallet balance',
          value: walletBalance,
          note: `${formatCurrency(walletBalance)} available`,
          icon: Wallet,
        },
        {
          label: 'My bookings',
          value: bookingsTotal,
          note: bookingsTotal ? 'Total service requests' : 'No bookings yet',
          icon: ClipboardList,
        },
        {
          label: 'Active bookings',
          value: customerActiveCount,
          note: customerActiveCount ? 'Requested or in progress' : 'No active bookings',
          icon: Clock,
        },
        {
          label: 'Completed bookings',
          value: customerCompletedCount,
          note: customerCompletedCount ? 'Finished services' : 'None completed yet',
          icon: Check,
        },
      ]
    }

    if (role === 'provider') {
      return [
        {
          label: 'New jobs',
          value: providerOpenRequests.length,
          note: providerProfile?.status === 'verified'
            ? (providerOpenRequests.length ? 'Open requests in your areas' : 'No new requests right now')
            : 'Available once verified',
          icon: Sparkles,
        },
        {
          label: 'Active jobs',
          value: providerActiveCount,
          note: providerActiveCount ? 'Accepted or in progress' : 'No active jobs',
          icon: Briefcase,
        },
        {
          label: 'Completed jobs',
          value: providerCompletedCount,
          note: providerCompletedCount ? 'Finished visits' : 'None completed yet',
          icon: Check,
        },
        {
          label: 'Assigned jobs',
          value: providerMyJobs.length,
          note: providerMyJobs.length ? 'Total jobs accepted' : 'No assigned jobs yet',
          icon: ClipboardList,
        },
      ]
    }

    return dashboardStats.map((stat) => ({
      ...stat,
      icon: dashboardIcons[stat.icon],
    }))
  }, [
    role,
    walletBalance,
    bookingsTotal,
    customerActiveCount,
    customerCompletedCount,
    providerOpenRequests.length,
    providerProfile?.status,
    providerActiveCount,
    providerCompletedCount,
    providerMyJobs.length,
  ])

  const heroActions = useMemo(() => {
    if (role === 'customer') {
      return [
        { label: 'Book a service', path: '/services', icon: Compass },
        { label: 'My bookings', path: '/bookings', icon: ClipboardList },
      ]
    }
    if (role === 'provider') {
      const actions = [{ label: 'Provider jobs', path: '/provider/jobs', icon: Briefcase }]
      if (!loading && !providerProfile) {
        actions.push({ label: 'Complete application', path: '/provider/apply', icon: ShieldCheck })
      }
      return actions
    }
    return quickActions.slice(0, 2).map((action) => ({
      ...action,
      icon: dashboardIcons[action.icon],
    }))
  }, [role, loading, providerProfile])

  const roleActivityItems = useMemo(() => {
    if (role === 'admin') return recentActivity
    return bookings.slice(0, 5).map((item) => ({
      id: item.id,
      title: `${item.trackingNumber} · ${item.service?.name || item.category || 'Service'}`,
      detail: `${item.status} · ${item.area}`,
      time: formatDateTime(item.createdAt || item.scheduledAt),
      icon: item.status === 'Completed' ? Check : Briefcase,
      tone: getBookingTone(item.status),
    }))
  }, [role, bookings])

  const roleChartSeries = useMemo(() => {
    if (role === 'admin') return dashboardChartData[period]
    return buildBookingChartSeries(bookings, period)
  }, [role, bookings, period])

  const roleDonutData = useMemo(() => {
    if (role === 'admin') return dashboardDonutData
    const requested = bookings.filter((item) => item.status === 'Requested').length
    const active = bookings.filter((item) => ASSIGNED_ACTIVE_STATUSES.has(item.status)).length
    const completed = bookings.filter((item) => item.status === 'Completed').length
    const cancelled = bookings.filter((item) => item.status === 'Cancelled').length
    return [
      { label: 'Requested', value: requested, color: 'var(--primary)' },
      { label: 'In progress', value: active, color: 'var(--accent)' },
      { label: 'Completed', value: completed, color: 'var(--success)' },
      { label: 'Cancelled', value: cancelled, color: 'var(--warning)' },
    ]
  }, [role, bookings])

  const providerBadgeStatus = providerProfile?.status || 'unsubmitted'
  const providerBadgeLabel = providerProfile
    ? `Verification: ${providerProfile.status}`
    : 'Not applied'

  return (
    <div className="dashboard-page">
      <section className="dashboard-welcome-banner dashboard-glass-card dashboard-enter" aria-labelledby="dashboard-welcome-title">
        <div className="dashboard-welcome-copy">
          <p className="dashboard-eyebrow">Your workspace</p>
          <h2 id="dashboard-welcome-title">{greeting}, {firstName}</h2>
          <p className="dashboard-muted-copy">
            {role === 'customer'
              ? 'Browse verified home and health services, track active bookings, and manage your wallet.'
              : role === 'provider'
                ? 'Track your verification status, open requests in your areas, and active service visits.'
                : 'A little progress, thoughtfully made. Here’s your workspace at a glance.'}
          </p>
          <div className="dashboard-hero-meta">
            <span className="dashboard-role-badge" data-role={role}>
              <Sparkles size={12} aria-hidden="true" />
              {roleLabel}
            </span>
            {role === 'provider' && !loading && (
              <Link
                to="/provider/apply"
                className="dashboard-role-badge"
                style={getStatusToneStyle(providerProfile ? providerBadgeStatus : 'pending')}
              >
                {providerProfile?.status === 'verified' ? (
                  <ShieldCheck size={12} aria-hidden="true" />
                ) : (
                  <ShieldAlert size={12} aria-hidden="true" />
                )}
                {providerBadgeLabel}
              </Link>
            )}
            <span className="dashboard-date-chip">
              <CalendarDays size={14} aria-hidden="true" />
              {today}
            </span>
          </div>
          <div className="dashboard-hero-actions">
            {heroActions.map((action, index) => {
              const Icon = action.icon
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
            <h2 id="dashboard-stats-title">
              {role === 'customer' ? 'Your bookings & wallet' : role === 'provider' ? 'Your jobs overview' : 'Your progress'}
            </h2>
          </div>
          <span className="dashboard-period-label">
            <Activity size={14} aria-hidden="true" />
            {role === 'admin' ? 'This week' : 'Live'}
          </span>
        </div>
        {loadError && (
          <p className="dashboard-empty-state" role="alert">{loadError}</p>
        )}
        <div className="dashboard-stat-grid" aria-busy={loading}>
          {roleStatCards.map((stat, index) => {
            const Icon = stat.icon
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
          ) : role !== 'admin' && bookings.length === 0 ? (
            <p className="dashboard-empty-state">Activity will appear here once you have bookings.</p>
          ) : (
            <AreaChart period={period} onPeriodChange={setPeriod} data={roleChartSeries} />
          )}
        </section>

        <section className="dashboard-content-card dashboard-glass-card dashboard-enter" style={{ '--enter-index': 3 }} aria-labelledby="focus-title">
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-eyebrow">At a glance</p>
              <h2 id="focus-title">{role === 'admin' ? 'Where time goes' : 'Booking breakdown'}</h2>
            </div>
          </div>
          {loading ? (
            <div className="dashboard-donut-skeleton" role="status" aria-label="Loading work distribution">
              <span className="dashboard-skeleton" />
              <span className="dashboard-skeleton" />
            </div>
          ) : role !== 'admin' && bookings.length === 0 ? (
            <p className="dashboard-empty-state">No booking statuses to break down yet.</p>
          ) : (
            <DonutChart
              data={roleDonutData}
              unit={role === 'admin' ? '%' : ''}
              centerLabel={role === 'admin' ? 'tracked' : 'total'}
            />
          )}
        </section>
      </div>

      <section className="dashboard-content-card dashboard-glass-card dashboard-enter" style={{ '--enter-index': 4 }} aria-labelledby="activity-title">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">The latest</p>
            <h2 id="activity-title">{role === 'admin' ? 'Recent activity' : 'Recent bookings'}</h2>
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
        ) : roleActivityItems.length ? (
          <ol className="dashboard-activity-list">
            {roleActivityItems.map((item) => {
              const Icon = role === 'admin' ? dashboardIcons[item.icon] : item.icon
              return (
                <li className="dashboard-activity-row" data-tone={item.tone} key={item.id || item.title}>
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
          <p className="dashboard-empty-state">
            {role === 'customer'
              ? 'No bookings yet. Use Book a service to create your first booking.'
              : role === 'provider'
                ? 'No matching requests or assigned jobs yet.'
                : 'Your recent activity will appear here.'}
          </p>
        )}
      </section>
    </div>
  )
}

export default Dashboard
