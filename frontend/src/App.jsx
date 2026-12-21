import { useCallback, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import AnimatedBackground from './components/AnimatedBackground.jsx'
import AdminRoute from './components/AdminRoute.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import RoleRoute from './components/RoleRoute.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { SocketProvider } from './context/SocketContext.jsx'
import { useAuth } from './context/useAuth.js'
import { ToastProvider } from './components/toast/ToastProvider.jsx'
import { navItems } from './config/brand.js'
import DashboardLayout from './layouts/DashboardLayout.jsx'
import Auth from './pages/Auth.jsx'
import AuthCallback from './pages/AuthCallback.jsx'
import AdminOverview from './pages/AdminOverview.jsx'
import AdminBookings from './pages/AdminBookings.jsx'
import AdminProviders from './pages/AdminProviders.jsx'
import AdminUsers from './pages/AdminUsers.jsx'
import BookingDetail from './pages/BookingDetail.jsx'
import BookingForm from './pages/BookingForm.jsx'
import Dashboard from './pages/Dashboard.jsx'
import MyBookings from './pages/MyBookings.jsx'
import Notifications from './pages/Notifications.jsx'
import Privacy from './pages/Privacy.jsx'
import Profile from './pages/Profile.jsx'
import ProviderApply from './pages/ProviderApply.jsx'
import ProviderJobs from './pages/ProviderJobs.jsx'
import Receipt from './pages/Receipt.jsx'
import Services from './pages/Services.jsx'
import Terms from './pages/Terms.jsx'
import Wallet from './pages/Wallet.jsx'
import { ComingSoonPage } from './pages/DashboardPages.jsx'
import { DashboardNotFoundPage, NotFoundPage } from './pages/NotFound.jsx'
import Welcome from './pages/Welcome.jsx'
import { normalizeRole } from './utils/roles.js'
import api from './api/axios.js'

function RouteLoading() {
  return (
    <main className="grid min-h-screen place-items-center px-6 text-sm text-[var(--text-muted)]" role="status">
      Loading your account…
    </main>
  )
}

function AuthRoute() {
  const { user, loading, login, signup, welcomeTransitionPending } = useAuth()
  const navigate = useNavigate()
  const handleSuccess = useCallback(async () => {
    if (normalizeRole(user?.role) !== 'provider') {
      navigate('/welcome')
      return
    }

    try {
      const { data } = await api.get('/providers/me')
      navigate(data?.provider ? '/welcome' : '/provider/apply')
    } catch {
      navigate('/welcome')
    }
  }, [navigate, user?.role])

  if (loading) return <RouteLoading />
  if (user && !welcomeTransitionPending) return <Navigate to="/dashboard" replace />

  return <Auth onLogin={login} onSignup={signup} onSuccess={handleSuccess} />
}

function DashboardNavRoute({ item, notFound = false }) {
  const { user } = useAuth()
  const role = normalizeRole(user?.role)

  if (!item.roles.includes(role)) return <Navigate to="/dashboard" replace />
  if (notFound) return <DashboardNotFoundPage />
  return <ComingSoonPage item={item} />
}

const IMPLEMENTED_NAV_PATHS = new Set([
  '/dashboard',
  '/profile',
  '/services',
  '/bookings',
  '/wallet',
  '/notifications',
  '/provider/apply',
  '/provider/jobs',
])

function AppRoutes() {
  const location = useLocation()

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('portal-theme')
    if (savedTheme === 'light' || savedTheme === 'dark') {
      document.documentElement.dataset.theme = savedTheme
    }
  }, [])

  return (
    <div className="app-shell">
      <AnimatedBackground intensity={location.pathname === '/' ? 'full' : 'soft'} />
      <div className="app-content">
        <Routes>
          <Route path="/" element={<AuthRoute />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route
            path="/welcome"
            element={
              <ProtectedRoute>
                <Welcome />
              </ProtectedRoute>
            }
          />
          <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route
              path="profile"
              element={
                <RoleRoute allowedRoles={['customer', 'provider', 'admin']}>
                  <Profile />
                </RoleRoute>
              }
            />
            <Route
              path="services"
              element={
                <RoleRoute allowedRoles={['customer']}>
                  <Services />
                </RoleRoute>
              }
            />
            <Route
              path="book"
              element={
                <RoleRoute allowedRoles={['customer']}>
                  <BookingForm />
                </RoleRoute>
              }
            />
            <Route
              path="book/:serviceId"
              element={
                <RoleRoute allowedRoles={['customer']}>
                  <BookingForm />
                </RoleRoute>
              }
            />
            <Route
              path="bookings"
              element={
                <RoleRoute allowedRoles={['customer']}>
                  <MyBookings />
                </RoleRoute>
              }
            />
            <Route
              path="bookings/:id"
              element={
                <RoleRoute allowedRoles={['customer', 'provider', 'admin']}>
                  <BookingDetail />
                </RoleRoute>
              }
            />
            <Route
              path="bookings/:id/receipt"
              element={
                <RoleRoute allowedRoles={['customer', 'admin']}>
                  <Receipt />
                </RoleRoute>
              }
            />
            <Route
              path="wallet"
              element={
                <RoleRoute allowedRoles={['customer']}>
                  <Wallet />
                </RoleRoute>
              }
            />
            <Route
              path="notifications"
              element={
                <RoleRoute allowedRoles={['customer', 'provider', 'admin']}>
                  <Notifications />
                </RoleRoute>
              }
            />
            <Route
              path="provider/apply"
              element={
                <RoleRoute allowedRoles={['provider']}>
                  <ProviderApply />
                </RoleRoute>
              }
            />
            <Route
              path="provider/jobs"
              element={
                <RoleRoute allowedRoles={['provider']}>
                  <ProviderJobs />
                </RoleRoute>
              }
            />
            <Route
              path="admin"
              element={
                <AdminRoute>
                  <AdminOverview />
                </AdminRoute>
              }
            />
            <Route
              path="admin/users"
              element={
                <AdminRoute>
                  <AdminUsers />
                </AdminRoute>
              }
            />
            <Route
              path="admin/providers"
              element={
                <AdminRoute>
                  <AdminProviders />
                </AdminRoute>
              }
            />
            <Route
              path="admin/bookings"
              element={
                <AdminRoute>
                  <AdminBookings />
                </AdminRoute>
              }
            />
            <Route path="dashboard/*" element={<DashboardNotFoundPage />} />
            <Route
              path="admin/*"
              element={
                <AdminRoute>
                  <DashboardNotFoundPage />
                </AdminRoute>
              }
            />
            {navItems
              .filter((item) => !IMPLEMENTED_NAV_PATHS.has(item.path) && !item.path.startsWith('/admin'))
              .map((item) => (
                [
                  <Route
                    key={item.path}
                    path={item.path.slice(1)}
                    element={<DashboardNavRoute item={item} />}
                  />,
                  <Route
                    key={`${item.path}-not-found`}
                    path={`${item.path.slice(1)}/*`}
                    element={<DashboardNavRoute item={item} notFound />}
                  />,
                ]
              ))}
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </div>
  )
}

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AuthProvider>
          <SocketProvider>
            <AppRoutes />
          </SocketProvider>
        </AuthProvider>
      </BrowserRouter>
    </ToastProvider>
  )
}

export default App
