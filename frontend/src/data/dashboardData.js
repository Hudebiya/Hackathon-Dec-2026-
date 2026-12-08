export const dashboardStats = [
  { label: 'Active projects', value: 12, note: '+2 this month', icon: 'Folder', trend: 16 },
  { label: 'Tasks completed', value: 38, note: 'On a great streak', icon: 'Check', trend: 12 },
  { label: 'Collaborators', value: 6, note: 'Across 3 teams', icon: 'UsersRound', trend: -4 },
  { label: 'Focus hours', value: 24, note: '+4 this week', icon: 'Clock', trend: 8 },
]

export const recentActivity = [
  {
    title: 'Project brief updated',
    detail: 'You added goals to the launch plan.',
    time: '12 min ago',
    icon: 'FileText',
    tone: 'primary',
  },
  {
    title: 'A new teammate joined',
    detail: 'Maya Chen joined your workspace.',
    time: '1 hour ago',
    icon: 'UsersRound',
    tone: 'accent',
  },
  {
    title: 'Milestone completed',
    detail: 'The first prototype is ready to review.',
    time: 'Yesterday',
    icon: 'Check',
    tone: 'success',
  },
  {
    title: 'New message received',
    detail: 'Alex left a note on your project.',
    time: 'Yesterday',
    icon: 'MessageCircle',
    tone: 'warning',
  },
]

export const quickActions = [
  { label: 'Explore ideas', detail: 'Find inspiration and people', path: '/explore', icon: 'Compass' },
  { label: 'Check activity', detail: 'See what your team is doing', path: '/activity', icon: 'Activity' },
  { label: 'Open messages', detail: 'Pick up the conversation', path: '/messages', icon: 'MessageCircle' },
]

export const dashboardChartData = {
  '7d': [
    { label: 'Mon', value: 38 },
    { label: 'Tue', value: 58 },
    { label: 'Wed', value: 46 },
    { label: 'Thu', value: 76 },
    { label: 'Fri', value: 62 },
    { label: 'Sat', value: 88 },
    { label: 'Sun', value: 54 },
  ],
  '30d': [
    { label: 'Wk 1', value: 32 },
    { label: 'Wk 2', value: 56 },
    { label: 'Wk 3', value: 48 },
    { label: 'Wk 4', value: 82 },
  ],
}

export const dashboardDonutData = [
  { label: 'Focused work', value: 42, color: 'var(--primary)' },
  { label: 'Collaboration', value: 28, color: 'var(--accent)' },
  { label: 'Planning', value: 18, color: 'var(--success)' },
  { label: 'Breaks', value: 12, color: 'var(--warning)' },
]

export const dashboardNotifications = [
  { title: 'New teammate', detail: 'Maya joined your workspace.', time: '12 min ago' },
  { title: 'Milestone complete', detail: 'Your prototype is ready to review.', time: '1 hour ago' },
  { title: 'Weekly recap', detail: 'Your team made great progress this week.', time: 'Yesterday' },
]
