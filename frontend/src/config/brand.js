// Throwaway demo accounts: these passwords are public demo-only values rendered only when import.meta.env.VITE_DEMO_MODE === 'true'.
export const roles = [
  { key: 'admin', label: 'Admin', email: 'adminportal@gmail.com', password: 'Admin123!' },
  { key: 'customer', label: 'Customer', email: 'customer@sahulat.local', password: 'test7788' },
  { key: 'provider', label: 'Provider', email: 'provider@sahulat.local', password: 'test7788' },
]

export const floatingCards = [
  { icon: 'Sparkles', title: 'Dream boldly', subtitle: 'Start with a bright idea.' },
  { icon: 'UsersRound', title: 'Build together', subtitle: 'Find your people.' },
  { icon: 'Trophy', title: 'Ship something', subtitle: 'Make your mark.' },
]

export const taglines = [
  'Your next big idea is waiting.',
  'Find your team and make it real.',
  'Build something worth talking about.',
]

export const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: 'LayoutDashboard', roles: ['customer', 'provider', 'admin'] },
  { label: 'Services', path: '/services', icon: 'Compass', roles: ['customer'] },
  { label: 'My Bookings', path: '/bookings', icon: 'ClipboardList', roles: ['customer'] },
  { label: 'Wallet', path: '/wallet', icon: 'Wallet', roles: ['customer'] },
  { label: 'Apply / Status', path: '/provider/apply', icon: 'ShieldCheck', roles: ['provider'] },
  { label: 'Jobs', path: '/provider/jobs', icon: 'Briefcase', roles: ['provider'] },
  { label: 'Notifications', path: '/notifications', icon: 'Bell', roles: ['customer', 'provider', 'admin'] },
  { label: 'Profile', path: '/profile', icon: 'UserRound', roles: ['customer', 'provider', 'admin'] },
  { label: 'Overview', path: '/admin', icon: 'LayoutDashboard', roles: ['admin'], adminOnly: true },
  { label: 'Users', path: '/admin/users', icon: 'UsersRound', roles: ['admin'], adminOnly: true },
  { label: 'Providers', path: '/admin/providers', icon: 'ShieldCheck', roles: ['admin'], adminOnly: true },
  { label: 'Bookings', path: '/admin/bookings', icon: 'FileText', roles: ['admin'], adminOnly: true },
]

export const profileFields = [
  { key: 'name', label: 'Name', type: 'text', placeholder: 'Your name', maxLength: 30 },
  { key: 'phone', label: 'Phone', type: 'tel', placeholder: 'Your phone number', maxLength: 30 },
  { key: 'location', label: 'Location', type: 'text', placeholder: 'City or region', maxLength: 100 },
  { key: 'bio', label: 'Bio', type: 'textarea', placeholder: 'A little about you', maxLength: 200 },
]

// Change these two values to rebrand the portal.
const brand = {
  name: 'Sahulat',
  tagline: 'Verified home & health services on demand.',
}

export default brand
