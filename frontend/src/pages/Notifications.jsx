import { Bell, Check, CheckCheck, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios.js'
import { useToast } from '../components/toast/useToast.js'
import { useAuth } from '../context/useAuth.js'
import { useSocket } from '../context/useSocket.js'
import { formatDateTime, normalizeRole } from '../utils/roles.js'
import './Admin.css'

function Notifications() {
  const { user } = useAuth()
  const toast = useToast()
  const { unreadCount, setUnreadCount, lastNotification } = useSocket()
  const [notifications, setNotifications] = useState([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [markingAll, setMarkingAll] = useState(false)
  const role = normalizeRole(user?.role)

  useEffect(() => {
    let active = true
    api.get('/notifications', { params: { page, limit: 20 } })
      .then(({ data }) => {
        if (!active) return
        setNotifications(data?.notifications || [])
        setPages(Math.max(1, data?.pages || 1))
        if (typeof data?.unreadCount === 'number') {
          setUnreadCount(data.unreadCount)
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Unable to load notifications.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [page, lastNotification, setUnreadCount, toast])

  const handleMarkRead = async (notificationId) => {
    try {
      await api.patch(`/notifications/${notificationId}/read`)
      setNotifications((list) =>
        list.map((item) => (item.id === notificationId ? { ...item, read: true } : item))
      )
      setUnreadCount((count) => Math.max(0, count - 1))
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to mark notification as read.')
    }
  }

  const handleMarkAllRead = async () => {
    setMarkingAll(true)
    try {
      await api.patch('/notifications/read-all')
      setNotifications((list) => list.map((item) => ({ ...item, read: true })))
      setUnreadCount(0)
      toast.success('All notifications marked as read.')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to mark all notifications as read.')
    } finally {
      setMarkingAll(false)
    }
  }

  const getTargetPath = (item) => {
    if (!item.booking) return null
    if (role === 'provider') return '/provider/jobs'
    if (role === 'admin') return '/admin/bookings'
    return `/bookings/${item.booking}`
  }

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Inbox</p>
          <h2 className="admin-page-title">Notifications</h2>
          <p className="dashboard-muted-copy">
            {unreadCount} unread {unreadCount === 1 ? 'notification' : 'notifications'}.
          </p>
        </div>
        <button
          type="button"
          className="admin-button admin-button-secondary"
          disabled={markingAll || unreadCount === 0}
          onClick={handleMarkAllRead}
        >
          <CheckCheck size={16} aria-hidden="true" />
          {markingAll ? 'Updating…' : 'Mark all read'}
        </button>
      </header>

      <section className="admin-users-panel dashboard-glass-card">
        {loading ? (
          <p className="p-4 text-sm text-[var(--text-muted)]" role="status">Loading notifications…</p>
        ) : notifications.length ? (
          <ol className="dashboard-activity-list">
            {notifications.map((item) => {
              const target = getTargetPath(item)
              return (
                <li
                  key={item.id}
                  className="dashboard-activity-row"
                  data-tone={item.read ? undefined : 'primary'}
                  style={{ opacity: item.read ? 0.72 : 1 }}
                >
                  <span className="dashboard-activity-icon">
                    <Bell size={15} aria-hidden="true" />
                  </span>
                  <span className="dashboard-activity-copy">
                    <strong>
                      {item.title}{' '}
                      {!item.read && (
                        <span className="admin-you-badge">New</span>
                      )}
                    </strong>
                    <span>{item.message}</span>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                      <time>{formatDateTime(item.createdAt)}</time>
                      {target && (
                        <Link to={target} className="font-semibold text-[var(--primary)]">
                          Open
                        </Link>
                      )}
                      {!item.read && (
                        <button
                          type="button"
                          className="admin-text-button inline-flex items-center gap-1"
                          onClick={() => handleMarkRead(item.id)}
                        >
                          <Check size={12} aria-hidden="true" />
                          Mark read
                        </button>
                      )}
                    </div>
                  </span>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="admin-empty-state">
            <strong>No notifications yet</strong>
            <span>Live updates about bookings and payments will appear here.</span>
          </div>
        )}

        <div className="admin-pagination mt-4">
          <p>Page {page} of {pages}</p>
          <div className="admin-pagination-controls">
            <button
              type="button"
              className="admin-icon-button"
              aria-label="Previous page"
              disabled={loading || page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="admin-icon-button"
              aria-label="Next page"
              disabled={loading || page >= pages}
              onClick={() => setPage((value) => value + 1)}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default Notifications
