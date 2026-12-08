import { Activity, CalendarCheck, CreditCard, ShieldCheck, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios.js'
import DashboardStatCard from '../components/DashboardStatCard.jsx'
import { roles } from '../config/brand.js'
import { formatCurrency } from '../utils/roles.js'
import './Admin.css'

const roleLabels = Object.fromEntries(
  roles
    .filter((role) => role.key && role.label)
    .map(({ key, label }) => [key, label])
)

function StatSkeleton() {
  return (
    <article className="dashboard-stat-card dashboard-glass-card dashboard-stat-skeleton" aria-hidden="true">
      <span className="dashboard-skeleton dashboard-skeleton-icon" />
      <span className="dashboard-skeleton admin-stat-skeleton-label" />
      <span className="dashboard-skeleton admin-stat-skeleton-value" />
      <span className="dashboard-skeleton admin-stat-skeleton-note" />
    </article>
  )
}

function BreakdownPanel({ title, values, loading, error }) {
  const entries = Object.entries(values || {})
  const maxCount = Math.max(1, ...entries.map(([, count]) => Number(count) || 0))

  return (
    <section className="admin-chart-card dashboard-glass-card" aria-label={title}>
      <div className="dashboard-section-heading">
        <div>
          <p className="dashboard-eyebrow">Bookings</p>
          <h2>{title}</h2>
        </div>
      </div>

      {loading ? (
        <div className="admin-chart-skeleton" role="status" aria-label={`Loading ${title.toLowerCase()}`}>
          {[0, 1, 2].map((item) => (
            <div className="admin-chart-skeleton-row" key={item}>
              <span className="dashboard-skeleton admin-stat-skeleton-label" />
              <span className="dashboard-skeleton admin-chart-skeleton-bar" />
            </div>
          ))}
        </div>
      ) : error ? (
        <p className="admin-empty-copy">{title} are unavailable until statistics load.</p>
      ) : entries.length ? (
        <div className="admin-role-chart" role="group" aria-label={title}>
          {entries.map(([label, count], index) => {
            const numericCount = Number(count) || 0
            return (
              <div className="admin-role-bar-row" key={label}>
                <div className="admin-role-bar-label">
                  <span>{label}</span>
                  <strong>{numericCount}</strong>
                </div>
                <div
                  className="admin-role-bar-track"
                  role="progressbar"
                  aria-label={`${label}: ${numericCount}`}
                  aria-valuemin={0}
                  aria-valuemax={maxCount}
                  aria-valuenow={numericCount}
                >
                  <span
                    className="admin-role-bar-fill"
                    style={{
                      '--role-scale': numericCount === 0 ? 0 : Math.max(0.03, numericCount / maxCount),
                      '--bar-index': index,
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="admin-empty-copy">No {title.toLowerCase()} are available yet.</p>
      )}
    </section>
  )
}

function AdminOverview() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true

    api.get('/admin/stats')
      .then(({ data }) => {
        if (active) setStats(data)
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
            'Unable to load admin statistics. Please try again.'
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [retry])

  const counts = Object.entries(stats?.usersByRole || {})
  const maxRoleCount = Math.max(1, ...counts.map(([, count]) => count))

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Administration</p>
          <h2 className="admin-page-title">Overview</h2>
          <p className="dashboard-muted-copy">
            A quick look at the people in your workspace.
          </p>
        </div>
        <Link to="/admin/users" className="admin-button admin-button-primary">
          <UsersRound size={16} aria-hidden="true" />
          Manage users
        </Link>
      </header>

      <section className="dashboard-enter" style={{ '--enter-index': 1 }} aria-labelledby="admin-stats-title">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">Workspace snapshot</p>
            <h2 id="admin-stats-title">User statistics</h2>
          </div>
          <span className="dashboard-period-label">
            <Activity size={14} aria-hidden="true" />
            Last 7 days
          </span>
        </div>

        {error && (
          <div className="admin-feedback admin-feedback-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="admin-text-button"
              onClick={() => {
                setLoading(true)
                setError('')
                setRetry((value) => value + 1)
              }}
            >
              Try again
            </button>
          </div>
        )}

        <div
          className="dashboard-stat-grid"
          aria-busy={loading}
          role={loading ? 'status' : undefined}
          aria-label={loading ? 'Loading user statistics' : undefined}
        >
          {loading ? (
            [0, 1, 2, 3, 4, 5, 6, 7].map((item) => <StatSkeleton key={item} />)
          ) : stats ? (
            <>
              <DashboardStatCard
                icon={UsersRound}
                label="Total users"
                value={stats.totalUsers}
                note="Accounts in this workspace"
                index={0}
              />
              <DashboardStatCard
                icon={Activity}
                label="New users"
                value={stats.newUsersLast7Days}
                note="Joined in the last 7 days"
                index={1}
              />
              {counts.map(([role, count], index) => (
                <DashboardStatCard
                  key={role}
                  icon={ShieldCheck}
                  label={`${roleLabels[role] || role} users`}
                  value={count}
                  note={`Accounts with the ${role} role`}
                  index={index + 2}
                />
              ))}
              <DashboardStatCard
                icon={CalendarCheck}
                label="Total bookings"
                value={stats.totalBookings ?? 0}
                note="All service bookings"
                index={counts.length + 2}
              />
              <DashboardStatCard
                icon={CreditCard}
                label="Simulated revenue"
                value={stats.revenue?.total ?? 0}
                note={`${formatCurrency(stats.revenue?.total ?? 0)} total · ${formatCurrency(stats.revenue?.last7Days ?? 0)} in the last 7 days`}
                index={counts.length + 3}
              />
              <DashboardStatCard
                icon={ShieldCheck}
                label="Pending providers"
                value={stats.providersByStatus?.pending ?? 0}
                note="Applications awaiting review"
                index={counts.length + 4}
              />
              <DashboardStatCard
                icon={ShieldCheck}
                label="Verified providers"
                value={stats.providersByStatus?.verified ?? 0}
                note="Approved provider accounts"
                index={counts.length + 5}
              />
            </>
          ) : null}
        </div>
      </section>

      <section className="admin-chart-card dashboard-glass-card dashboard-enter" style={{ '--enter-index': 2 }} aria-labelledby="users-by-role-title">
        <div className="dashboard-section-heading">
          <div>
            <p className="dashboard-eyebrow">Distribution</p>
            <h2 id="users-by-role-title">Users by role</h2>
          </div>
          <span className="admin-chart-icon" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
        </div>

        {loading ? (
          <div className="admin-chart-skeleton" role="status" aria-label="Loading role distribution">
            {[0, 1, 2].map((item) => (
              <div className="admin-chart-skeleton-row" key={item}>
                <span className="dashboard-skeleton admin-stat-skeleton-label" />
                <span className="dashboard-skeleton admin-chart-skeleton-bar" />
              </div>
            ))}
          </div>
        ) : error ? (
          <p className="admin-empty-copy">Role distribution is unavailable until statistics load.</p>
        ) : counts.length ? (
          <div className="admin-role-chart" role="group" aria-label="User counts by role">
            {counts.map(([role, count], index) => (
              <div className="admin-role-bar-row" key={role}>
                <div className="admin-role-bar-label">
                  <span>{roleLabels[role] || role}</span>
                  <strong>{count}</strong>
                </div>
                <div
                  className="admin-role-bar-track"
                  role="progressbar"
                  aria-label={`${roleLabels[role] || role} users`}
                  aria-valuemin={0}
                  aria-valuemax={maxRoleCount}
                  aria-valuenow={count}
                >
                  <span
                    className="admin-role-bar-fill"
                    style={{
                      '--role-scale': count === 0 ? 0 : Math.max(0.03, count / maxRoleCount),
                      '--bar-index': index,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          !loading && (
            <p className="admin-empty-copy">No role statistics are available yet.</p>
          )
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-3" aria-label="Booking breakdowns">
        <BreakdownPanel
          title="Bookings by status"
          values={stats?.bookingsByStatus}
          loading={loading}
          error={Boolean(error)}
        />
        <BreakdownPanel
          title="Bookings by category"
          values={stats?.bookingsByCategory}
          loading={loading}
          error={Boolean(error)}
        />
        <BreakdownPanel
          title="Bookings by area"
          values={stats?.bookingsByArea}
          loading={loading}
          error={Boolean(error)}
        />
      </section>
    </div>
  )
}

export default AdminOverview
