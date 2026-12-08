import {
  Activity,
  Bell,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { dashboardNotifications } from '../data/dashboardData.js'
import { navItems } from '../config/brand.js'
import brand from '../config/brand.js'
import { useToast } from '../components/toast/useToast.js'
import { useAuth } from '../context/useAuth.js'
import { useSocket } from '../context/useSocket.js'
import { normalizeRole } from '../utils/roles.js'
import UserAvatar from '../components/UserAvatar.jsx'
import './DashboardLayout.css'
import '../pages/Dashboard.css'

const navigationIcons = {
  LayoutDashboard,
  Compass,
  Activity,
  MessageCircle,
  Settings,
  UsersRound,
  FileText,
  Bell,
  Briefcase,
  ClipboardList,
  ShieldCheck,
  UserRound,
  Wallet,
}

function DashboardLayout() {
  const { user, logout } = useAuth()
  const { unreadCount } = useSocket()
  const toast = useToast()
  const location = useLocation()
  const role = normalizeRole(user?.role)
  const visibleNavItems = navItems.filter((item) =>
    item.roles.some((itemRole) => itemRole.toLowerCase() === role)
  )
  const primaryNavItems = visibleNavItems.filter((item) => !item.adminOnly)
  const adminNavItems = visibleNavItems.filter((item) => Boolean(item.adminOnly))
  const matchedNavItem = visibleNavItems.find((item) => location.pathname === item.path) ||
    visibleNavItems.find((item) => location.pathname.startsWith(`${item.path}/`))
  const extraPageTitle = location.pathname.startsWith('/book')
    ? 'Book Service'
    : location.pathname.endsWith('/receipt')
      ? 'Payment Receipt'
      : location.pathname.startsWith('/bookings/')
        ? 'Booking Detail'
        : location.pathname === '/profile'
          ? 'Profile'
          : null
  const activeItem = matchedNavItem || (extraPageTitle ? { path: location.pathname, label: extraPageTitle } : null)
  const activePath = matchedNavItem?.path
  const pageTitle = extraPageTitle || activeItem?.label || 'Page not found'
  const displayName = user?.name || user?.username || 'Workspace member'

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [theme, setTheme] = useState(() => {
    const savedTheme = window.localStorage.getItem('portal-theme')
    if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
  })
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [navIndicator, setNavIndicator] = useState(null)

  const sidebarRef = useRef(null)
  const sidebarHandleRef = useRef(null)
  const sidebarCloseRef = useRef(null)
  const hoverTimerRef = useRef(null)
  const hoverCooldownRef = useRef(null)
  const hoverBlockedRef = useRef(false)
  const navTrackRef = useRef(null)
  const navLinkRefs = useRef({})
  const notificationsRef = useRef(null)
  const notificationButtonRef = useRef(null)
  const userMenuRef = useRef(null)
  const userMenuButtonRef = useRef(null)
  const workspaceSearchRef = useRef(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem('portal-theme', theme)
  }, [theme])

  const clearHoverIntent = useCallback(() => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }, [])

  const openSidebar = useCallback((moveFocus = false) => {
    clearHoverIntent()
    setSidebarOpen(true)
    if (moveFocus) {
      window.requestAnimationFrame(() => sidebarCloseRef.current?.focus())
    }
  }, [clearHoverIntent])

  const closeSidebar = useCallback((restoreFocus = true) => {
    clearHoverIntent()
    setSidebarOpen(false)
    hoverBlockedRef.current = true
    if (hoverCooldownRef.current) window.clearTimeout(hoverCooldownRef.current)
    hoverCooldownRef.current = window.setTimeout(() => {
      hoverBlockedRef.current = false
      hoverCooldownRef.current = null
    }, 400)
    if (restoreFocus) {
      window.requestAnimationFrame(() => sidebarHandleRef.current?.focus())
    }
  }, [clearHoverIntent])

  const startHoverIntent = (event) => {
    if (
      event.pointerType !== 'mouse' ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches ||
      sidebarOpen ||
      hoverBlockedRef.current
    ) {
      return
    }
    clearHoverIntent()
    hoverTimerRef.current = window.setTimeout(() => {
      setSidebarOpen(true)
      hoverTimerRef.current = null
    }, 150)
  }

  const releaseHoverBlock = () => {
    if (!hoverBlockedRef.current) return
    hoverBlockedRef.current = false
    if (hoverCooldownRef.current) window.clearTimeout(hoverCooldownRef.current)
    hoverCooldownRef.current = null
  }

  useEffect(() => {
    return () => {
      clearHoverIntent()
      if (hoverCooldownRef.current) window.clearTimeout(hoverCooldownRef.current)
    }
  }, [clearHoverIntent])

  useEffect(() => {
    if (!sidebarOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeSidebar()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [sidebarOpen, closeSidebar])

  useEffect(() => {
    if (!notificationsOpen && !userMenuOpen) return undefined

    const handlePointerDown = (event) => {
      if (!notificationsRef.current?.contains(event.target)) {
        setNotificationsOpen(false)
      }
      if (!userMenuRef.current?.contains(event.target)) {
        setUserMenuOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return
      if (notificationsOpen) {
        setNotificationsOpen(false)
        notificationButtonRef.current?.focus()
      }
      if (userMenuOpen) {
        setUserMenuOpen(false)
        userMenuButtonRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [notificationsOpen, userMenuOpen])

  useEffect(() => {
    const handleSearchShortcut = (event) => {
      if (
        typeof event.key !== 'string' ||
        event.key.toLowerCase() !== 'k' ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey
      ) return

      event.preventDefault()
      const pageSearch = document.querySelector('.admin-search-field input')
      ;(pageSearch || workspaceSearchRef.current)?.focus()
    }

    document.addEventListener('keydown', handleSearchShortcut)
    return () => document.removeEventListener('keydown', handleSearchShortcut)
  }, [])

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const navTrack = navTrackRef.current
      const activeLink = activePath ? navLinkRefs.current[activePath] : null
      if (!navTrack || !activeLink) {
        setNavIndicator(null)
        return
      }

      const trackBounds = navTrack.getBoundingClientRect()
      const linkBounds = activeLink.getBoundingClientRect()
      setNavIndicator({
        top: linkBounds.top - trackBounds.top + navTrack.scrollTop,
        height: linkBounds.height,
      })
    }

    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [activePath, visibleNavItems.length])

  const handleLogout = async () => {
    setLogoutError('')
    setUserMenuOpen(false)
    setNotificationsOpen(false)
    try {
      await logout()
      toast.success('You have been logged out.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to log out.'
      setLogoutError(message)
      toast.error(message)
    }
  }

  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))

  return (
    <div className="dashboard-layout">
      {sidebarOpen && (
        <button
          type="button"
          className="dashboard-backdrop"
          aria-label="Close navigation"
          onClick={() => closeSidebar()}
        />
      )}

      <aside
        ref={sidebarRef}
        id="dashboard-sidebar"
        className={`dashboard-sidebar${sidebarOpen ? ' is-open' : ' is-closed'}`}
        aria-label="Workspace navigation"
        aria-hidden={!sidebarOpen}
        inert={!sidebarOpen}
        onPointerEnter={startHoverIntent}
        onPointerLeave={clearHoverIntent}
      >
        <div className="dashboard-sidebar-heading">
          <Link to="/dashboard" className="dashboard-wordmark" aria-label={`${brand.name} dashboard`}>
            {brand.name}
          </Link>
        </div>

        <div className="dashboard-nav-track" ref={navTrackRef}>
          {navIndicator && (
            <span
              aria-hidden="true"
              className="dashboard-nav-indicator"
              style={navIndicator}
            />
          )}
          <nav aria-label="Main navigation">
            <ul className="dashboard-nav-list">
              {primaryNavItems.map((item) => {
                const Icon = navigationIcons[item.icon]
                return (
                  <li key={item.path}>
                    <NavLink
                      ref={(element) => {
                        navLinkRefs.current[item.path] = element
                      }}
                      to={item.path}
                      end={item.path === '/dashboard'}
                      aria-label={item.label}
                      className={({ isActive }) =>
                        `dashboard-nav-link${isActive ? ' is-active' : ''}`
                      }
                    >
                      <Icon className="dashboard-nav-icon" size={19} aria-hidden="true" />
                      <span className="dashboard-sidebar-label">{item.label}</span>
                      {item.path === '/notifications' && unreadCount > 0 && (
                        <span
                          className="dashboard-sidebar-label ml-auto rounded-full bg-[var(--primary)] px-2 py-0.5 text-[10px] font-bold text-[var(--on-primary)]"
                          aria-label={`${unreadCount} unread notifications`}
                        >
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </NavLink>
                  </li>
                )
              })}
              <li className="dashboard-nav-divider" aria-hidden="true" />
              <li>
                <button
                  type="button"
                  className="dashboard-theme-toggle"
                  aria-label={theme === 'dark' ? 'Dark mode' : 'Light mode'}
                  aria-pressed={theme === 'dark'}
                  onClick={toggleTheme}
                >
                  {theme === 'dark' ? (
                    <Moon className="dashboard-nav-icon" size={19} aria-hidden="true" />
                  ) : (
                    <Sun className="dashboard-nav-icon" size={19} aria-hidden="true" />
                  )}
                  <span className="dashboard-sidebar-label">
                    {theme === 'dark' ? 'Dark mode' : 'Light mode'}
                  </span>
                  <span className={`dashboard-theme-track${theme === 'light' ? ' is-light' : ''}`}>
                    <Sun className="dashboard-theme-sun" size={13} aria-hidden="true" />
                    <Moon className="dashboard-theme-moon" size={13} aria-hidden="true" />
                    <span className="dashboard-theme-knob" />
                  </span>
                </button>
              </li>
              {adminNavItems.length > 0 && (
                <>
                  <li className="dashboard-nav-section">
                    <span className="dashboard-sidebar-label">Administration</span>
                  </li>
                  {adminNavItems.map((item) => {
                    const Icon = navigationIcons[item.icon]
                    return (
                      <li key={item.path}>
                        <NavLink
                          ref={(element) => {
                            navLinkRefs.current[item.path] = element
                          }}
                          to={item.path}
                          aria-label={item.label}
                          className={({ isActive }) =>
                            `dashboard-nav-link${isActive ? ' is-active' : ''}`
                          }
                        >
                          <Icon className="dashboard-nav-icon" size={19} aria-hidden="true" />
                          <span className="dashboard-sidebar-label">{item.label}</span>
                        </NavLink>
                      </li>
                    )
                  })}
                </>
              )}
            </ul>
          </nav>
        </div>

        <div className="dashboard-sidebar-bottom">
          <div className="dashboard-sidebar-user">
            <Link
              to="/profile"
              className="dashboard-sidebar-profile"
              aria-label={`View profile for ${displayName}`}
            >
              <UserAvatar name={displayName} src={user?.avatar} className="dashboard-avatar" />
              <span className="dashboard-sidebar-user-copy dashboard-sidebar-label">
                <span className="dashboard-sidebar-user-name">{displayName}</span>
                <span className="dashboard-role-badge" data-role={role}>
                  <ShieldCheck size={11} aria-hidden="true" />
                  {role}
                </span>
              </span>
            </Link>
            <button
              type="button"
              className="dashboard-logout-icon"
              aria-label="Log out"
              onClick={handleLogout}
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </div>

        {sidebarOpen && (
          <button
            ref={sidebarCloseRef}
            type="button"
            className="dashboard-sidebar-close"
            aria-label="Close dashboard navigation"
            aria-expanded="true"
            aria-controls="dashboard-sidebar"
            onClick={() => closeSidebar()}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
        )}
      </aside>

      {!sidebarOpen && (
        <button
          ref={sidebarHandleRef}
          type="button"
          className="dashboard-sidebar-handle"
          aria-label="Open dashboard navigation"
          aria-expanded="false"
          aria-controls="dashboard-sidebar"
          onPointerEnter={startHoverIntent}
          onPointerLeave={releaseHoverBlock}
          onClick={() => openSidebar(true)}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      )}

      <div className="dashboard-main">
        <header className="dashboard-header">
          <div className="dashboard-header-title">
            <p className="dashboard-eyebrow">{brand.name}</p>
            <h1>{pageTitle}</h1>
            <nav className="dashboard-breadcrumbs" aria-label="Breadcrumb">
              <ol>
                <li><Link to="/dashboard">Workspace</Link></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">{pageTitle}</li>
              </ol>
            </nav>
          </div>

          <label className="dashboard-search">
            <Search size={17} aria-hidden="true" />
            <input ref={workspaceSearchRef} type="search" aria-label="Search your workspace" placeholder="Search your workspace" />
            <kbd>{window.navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
          </label>

          <div className="dashboard-header-actions">
            <div className="dashboard-menu-anchor" ref={notificationsRef}>
              <button
                ref={notificationButtonRef}
                type="button"
                className="dashboard-header-icon"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                aria-controls="dashboard-notifications"
                onClick={() => {
                  setUserMenuOpen(false)
                  setNotificationsOpen((open) => !open)
                }}
              >
                <Bell size={19} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="dashboard-notification-badge" aria-hidden="true">{unreadCount}</span>
                )}
              </button>
              {notificationsOpen && (
                <section
                  id="dashboard-notifications"
                  className="dashboard-dropdown dashboard-notifications"
                  aria-label="Notifications"
                >
                  <div className="dashboard-dropdown-heading">
                    <h2>Notifications</h2>
                    <Link to="/notifications" onClick={() => setNotificationsOpen(false)} className="text-xs font-semibold text-[var(--primary)]">
                      {unreadCount} unread · View all
                    </Link>
                  </div>
                  <ul>
                    {dashboardNotifications.map((notification) => (
                      <li key={notification.title} className="dashboard-notification-item">
                        <span className="dashboard-notification-dot" aria-hidden="true" />
                        <span>
                          <strong>{notification.title}</strong>
                          <span>{notification.detail}</span>
                          <small>{notification.time}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <div className="dashboard-menu-anchor" ref={userMenuRef}>
              <button
                ref={userMenuButtonRef}
                type="button"
                className="dashboard-user-menu-trigger"
                aria-label={`Open user menu for ${displayName}`}
                aria-expanded={userMenuOpen}
                aria-controls="dashboard-user-menu"
                onClick={() => {
                  setNotificationsOpen(false)
                  setUserMenuOpen((open) => !open)
                }}
              >
                <UserAvatar name={displayName} src={user?.avatar} className="dashboard-avatar" />
                <span className="dashboard-header-user-copy">
                  <strong>{displayName}</strong>
                  <span className="dashboard-role-badge" data-role={role}>
                    <ShieldCheck size={11} aria-hidden="true" />
                    {role}
                  </span>
                </span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              {userMenuOpen && (
                <div
                  id="dashboard-user-menu"
                  className="dashboard-dropdown dashboard-user-menu"
                  role="menu"
                  aria-label="User menu"
                >
                  <div className="dashboard-user-menu-summary">
                    <UserAvatar name={displayName} src={user?.avatar} className="dashboard-avatar" />
                    <span>
                      <strong>{displayName}</strong>
                      <span>{user?.email || role}</span>
                    </span>
                  </div>
                  <Link
                    to="/profile"
                    role="menuitem"
                    className="dashboard-menu-item"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <UserRound size={16} aria-hidden="true" />
                    Profile
                  </Link>
                  <Link
                    to="/settings"
                    role="menuitem"
                    className="dashboard-menu-item"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <Settings size={16} aria-hidden="true" />
                    Settings
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    className="dashboard-menu-item is-danger"
                    onClick={handleLogout}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {logoutError && (
          <p className="dashboard-logout-error" role="alert">
            {logoutError}
          </p>
        )}

        <main className="dashboard-main-content" id="dashboard-main">
          <Outlet />
        </main>

        <footer className="dashboard-footer">
          <span>{brand.name} © {new Date().getFullYear()}</span>
          <nav aria-label="Footer links">
            <a href="#help">Help</a>
            <a href="#privacy">Privacy</a>
            <a href="#terms">Terms</a>
          </nav>
          <span className="dashboard-footer-note">Made for the hackathon</span>
        </footer>
      </div>
    </div>
  )
}

export default DashboardLayout
