import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import api from '../api/axios.js'
import AdminModal from '../components/AdminModal.jsx'
import { useToast } from '../components/toast/useToast.js'
import { roles } from '../config/brand.js'
import { useAuth } from '../context/useAuth.js'
import './Admin.css'

const pageSize = 10
const userRoles = roles
  .filter((role) => role.key && role.label)
  .map(({ key, label }) => ({ key, label }))
const roleLabels = Object.fromEntries(userRoles.map(({ key, label }) => [key, label]))
roleLabels.user = 'Customer'
const initialForm = {
  name: '',
  email: '',
  password: '',
  role: userRoles.find((role) => role.key === 'customer')?.key || userRoles[0]?.key,
}

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || fallback
}

function getInitials(name) {
  return String(name || 'User')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function formatJoinedDate(value) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function UserTableSkeleton() {
  return (
    <tbody aria-hidden="true">
      {[0, 1, 2, 3, 4].map((row) => (
        <tr className="admin-user-skeleton-row" key={row}>
          {[0, 1, 2, 3, 4].map((cell) => (
            <td key={cell}>
              <span className="dashboard-skeleton admin-table-skeleton" />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )
}

function AdminUsers() {
  const { user: currentUser } = useAuth()
  const toast = useToast()
  const [users, setUsers] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(0)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [actionError, setActionError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [actionUserId, setActionUserId] = useState('')
  const [modal, setModal] = useState(null)
  const [modalError, setModalError] = useState('')
  const [savingUser, setSavingUser] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [form, setForm] = useState(initialForm)

  const closeModal = useCallback(() => {
    setModal(null)
    setModalError('')
    setShowPassword(false)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let active = true
    const params = { search: debouncedSearch, page, limit: pageSize }
    if (roleFilter) params.role = roleFilter

    api.get('/admin/users', { params })
      .then(({ data }) => {
        if (!active) return
        setUsers(data.users)
        setTotal(data.total)
        setPages(data.pages)
      })
      .catch((requestError) => {
        if (active) {
          setListError(getErrorMessage(requestError, 'Unable to load users. Please try again.'))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [debouncedSearch, page, roleFilter, refresh])

  const openAddModal = () => {
    setForm({ ...initialForm })
    setModalError('')
    setModal({ kind: 'add' })
  }

  const openDeleteModal = (account) => {
    setModalError('')
    setModal({ kind: 'delete', account })
  }

  const handleRoleChange = async (account, nextRole) => {
    if (String(currentUser?.id) === String(account.id) || nextRole === account.role) return

    setActionUserId(account.id)
    setActionError('')
    setFeedback('')
    try {
      await api.patch(`/admin/users/${account.id}/role`, { role: nextRole })
      const message = `${account.name || account.username} role updated.`
      setFeedback(message)
      toast.success(message)
      setLoading(true)
      setListError('')
      setRefresh((value) => value + 1)
    } catch (requestError) {
      const message = getErrorMessage(requestError, 'Unable to update this user role.')
      setActionError(message)
      toast.error(message)
    } finally {
      setActionUserId('')
    }
  }

  const handleCreateUser = async (event) => {
    event.preventDefault()
    setSavingUser(true)
    setModalError('')

    try {
      await api.post('/admin/users', {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      })
      closeModal()
      const message = `${form.name.trim()} was added.`
      setFeedback(message)
      toast.success(message)
      setLoading(true)
      setListError('')
      setActionError('')
      setPage(1)
      setRefresh((value) => value + 1)
    } catch (requestError) {
      const message = getErrorMessage(requestError, 'Unable to add this user.')
      setModalError(message)
      toast.error(message)
    } finally {
      setSavingUser(false)
    }
  }

  const handleDeleteUser = async () => {
    if (modal?.kind !== 'delete') return
    const account = modal.account
    setSavingUser(true)
    setModalError('')

    try {
      await api.delete(`/admin/users/${account.id}`)
      closeModal()
      const message = `${account.name || account.username} was deleted.`
      setFeedback(message)
      toast.success(message)
      setLoading(true)
      setListError('')
      setActionError('')
      if (users.length === 1 && page > 1) {
        setPage((value) => value - 1)
      } else {
        setRefresh((value) => value + 1)
      }
    } catch (requestError) {
      const message = getErrorMessage(requestError, 'Unable to delete this user.')
      setModalError(message)
      toast.error(message)
    } finally {
      setSavingUser(false)
    }
  }

  const pagesForControls = Math.max(1, pages)
  const firstUser = total ? (page - 1) * pageSize + 1 : 0
  const lastUser = Math.min(page * pageSize, total)

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Administration</p>
          <h2 className="admin-page-title">Users</h2>
          <p className="dashboard-muted-copy">
            Manage workspace access, roles, and user accounts.
          </p>
        </div>
        <button
          type="button"
          className="admin-button admin-button-primary"
          onClick={openAddModal}
        >
          <UserPlus size={16} aria-hidden="true" />
          Add user
        </button>
      </header>

      <section className="admin-users-panel dashboard-glass-card dashboard-enter" style={{ '--enter-index': 1 }} aria-label="User management">
        <div className="admin-users-toolbar">
          <label className="admin-search-field">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search users by name or email</span>
            <input
              className="admin-search-input"
              type="search"
              value={search}
              placeholder="Search name or email"
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
                setLoading(true)
                setListError('')
              }}
            />
            <kbd>{window.navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
          </label>

          <label className="admin-select-field">
            <span className="sr-only">Filter users by role</span>
            <select
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value)
                setPage(1)
                setLoading(true)
                setListError('')
              }}
            >
              <option value="">All roles</option>
              {userRoles.map(({ key, label }) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </label>
          <span className="admin-total-count">{total} {total === 1 ? 'user' : 'users'}</span>
        </div>

        {feedback && (
          <p className="admin-feedback admin-feedback-success" role="status">
            {feedback}
          </p>
        )}
        {actionError && (
          <p className="admin-feedback admin-feedback-error" role="alert">
            {actionError}
          </p>
        )}
        {listError && (
          <div className="admin-feedback admin-feedback-error" role="alert">
            <span>{listError}</span>
            <button
              type="button"
              className="admin-text-button"
              onClick={() => {
                setLoading(true)
                setListError('')
                setRefresh((value) => value + 1)
              }}
            >
              Try again
            </button>
          </div>
        )}

        <div className="admin-table-wrap">
          {loading && <p className="sr-only" role="status">Loading users</p>}
          <table className="admin-user-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Joined</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            {loading ? (
              <UserTableSkeleton />
            ) : listError ? (
              <tbody>
                <tr>
                  <td className="admin-empty-cell" colSpan={5}>
                    <div className="admin-empty-state">
                      <strong>Unable to load users</strong>
                      <span>Use the retry control above to try again.</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            ) : users.length ? (
              <tbody>
                {users.map((account) => {
                  const name = account.name || account.username || 'Workspace member'
                  const isSelf = String(currentUser?.id) === String(account.id)
                  const isBusy = actionUserId === account.id
                  const normalizedAccountRole = account.role === 'user' ? 'customer' : account.role
                  const knownRole = userRoles.some(({ key }) => key === normalizedAccountRole)

                  return (
                    <tr className="admin-user-row" key={account.id}>
                      <td className="admin-user-identity" data-label="User">
                        <div className="admin-user-summary">
                          <span className="admin-user-avatar" aria-hidden="true">
                            {getInitials(name)}
                          </span>
                          <span className="admin-user-name">
                            <strong>{name}</strong>
                            {isSelf && <span className="admin-you-badge">You</span>}
                          </span>
                        </div>
                      </td>
                      <td data-label="Email">
                        <span className="admin-user-email">{account.email}</span>
                      </td>
                      <td data-label="Role">
                        <span className="dashboard-role-badge" data-role={account.role}>
                          <ShieldCheck size={11} aria-hidden="true" />
                          {roleLabels[account.role] || account.role}
                        </span>
                      </td>
                      <td data-label="Joined">
                        <time dateTime={account.createdAt || undefined}>
                          {formatJoinedDate(account.createdAt)}
                        </time>
                      </td>
                      <td className="admin-actions-cell" data-label="Actions">
                        <div className="admin-row-actions">
                          <label className="admin-row-role-select">
                            <span className="sr-only">Change role for {name}</span>
                            <select
                              value={normalizedAccountRole}
                              disabled={isSelf || isBusy}
                              onChange={(event) => handleRoleChange(account, event.target.value)}
                            >
                              {!knownRole && <option value={account.role}>{account.role}</option>}
                              {userRoles.map(({ key, label }) => (
                                <option key={key} value={key}>{label}</option>
                              ))}
                            </select>
                          </label>
                          <button
                            type="button"
                            className="admin-delete-button"
                            disabled={isSelf || isBusy}
                            aria-label={`Delete ${name}`}
                            onClick={() => openDeleteModal(account)}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            ) : (
              <tbody>
                <tr>
                  <td className="admin-empty-cell" colSpan={5}>
                    <div className="admin-empty-state">
                      <span className="admin-chart-icon" aria-hidden="true">
                        <Search size={18} />
                      </span>
                      <strong>{search || roleFilter ? 'No matching users' : 'No users yet'}</strong>
                      <span>
                        {search || roleFilter
                          ? 'Try a different search or role filter.'
                          : 'Add a user to get your workspace started.'}
                      </span>
                    </div>
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>

        <div className="admin-pagination" aria-label="User list pagination">
          <p>
            Showing {firstUser}–{lastUser} of {total}
          </p>
          <div className="admin-pagination-controls">
            <span>Page {Math.min(page, pagesForControls)} of {pagesForControls}</span>
            <button
              type="button"
              className="admin-icon-button"
              aria-label="Previous page"
              disabled={loading || page <= 1}
              onClick={() => {
                setLoading(true)
                setListError('')
                setPage((value) => Math.max(1, value - 1))
              }}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="admin-icon-button"
              aria-label="Next page"
              disabled={loading || page >= pagesForControls}
              onClick={() => {
                setLoading(true)
                setListError('')
                setPage((value) => value + 1)
              }}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {modal?.kind === 'add' && (
        <AdminModal
          title="Add user"
          description="Create an account and choose its workspace role."
          onClose={closeModal}
        >
          <form className="admin-modal-form" onSubmit={handleCreateUser}>
            <label className="admin-form-field">
              <span>Name</span>
              <input
                data-modal-autofocus
                type="text"
                name="name"
                autoComplete="name"
                required
                value={form.name}
                onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))}
              />
            </label>
            <label className="admin-form-field">
              <span>Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(event) => setForm((value) => ({ ...value, email: event.target.value }))}
              />
            </label>
            <label className="admin-form-field">
              <span>Password</span>
              <span className="admin-password-field">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={form.password}
                  onChange={(event) => setForm((value) => ({ ...value, password: event.target.value }))}
                />
                <button
                  type="button"
                  className="admin-icon-button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword
                    ? <EyeOff size={16} aria-hidden="true" />
                    : <Eye size={16} aria-hidden="true" />}
                </button>
              </span>
            </label>
            <label className="admin-form-field">
              <span>Role</span>
              <select
                required
                value={form.role}
                onChange={(event) => setForm((value) => ({ ...value, role: event.target.value }))}
              >
                {userRoles.map(({ key, label }) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>

            {modalError && <p className="admin-feedback admin-feedback-error" role="alert">{modalError}</p>}

            <div className="admin-modal-actions">
              <button type="button" className="admin-button admin-button-secondary" onClick={closeModal}>
                Cancel
              </button>
              <button type="submit" className="admin-button admin-button-primary" disabled={savingUser}>
                {savingUser ? 'Adding…' : 'Add user'}
              </button>
            </div>
          </form>
        </AdminModal>
      )}

      {modal?.kind === 'delete' && (
        <AdminModal
          title="Delete user?"
          description={`This will permanently remove ${modal.account.name || modal.account.username} from the workspace.`}
          onClose={closeModal}
        >
          {modalError && <p className="admin-feedback admin-feedback-error" role="alert">{modalError}</p>}
          <div className="admin-modal-actions">
            <button type="button" className="admin-button admin-button-secondary" onClick={closeModal}>
              Cancel
            </button>
            <button
              type="button"
              className="admin-button admin-button-danger"
              disabled={savingUser}
              onClick={handleDeleteUser}
            >
              {savingUser ? 'Deleting…' : 'Delete user'}
            </button>
          </div>
        </AdminModal>
      )}
    </div>
  )
}

export default AdminUsers
