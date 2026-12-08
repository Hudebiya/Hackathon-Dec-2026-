import { useEffect, useState } from 'react'
import api from '../api/axios.js'
import AdminModal from '../components/AdminModal.jsx'
import { useToast } from '../components/toast/useToast.js'
import './Admin.css'

const providerStatuses = ['pending', 'verified', 'rejected']

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || fallback
}

function getDocumentUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function ProviderTableSkeleton() {
  return (
    <tbody aria-hidden="true">
      {[0, 1, 2, 3].map((row) => (
        <tr className="admin-user-row" key={row}>
          {[0, 1, 2, 3, 4, 5, 6].map((cell) => (
            <td key={cell}>
              <span className="dashboard-skeleton admin-table-skeleton" />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )
}

function AdminProviders() {
  const toast = useToast()
  const [status, setStatus] = useState('pending')
  const [providers, setProviders] = useState([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [busyProviderId, setBusyProviderId] = useState('')
  const [rejectProvider, setRejectProvider] = useState(null)
  const [reason, setReason] = useState('')
  const [rejectError, setRejectError] = useState('')
  const [rejecting, setRejecting] = useState(false)

  useEffect(() => {
    let active = true

    api.get('/admin/providers', { params: { status } })
      .then(({ data }) => {
        if (active) {
          setProviders(data.providers || [])
          setListError('')
        }
      })
      .catch((error) => {
        if (active) {
          setListError(getErrorMessage(error, 'Unable to load providers. Please try again.'))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [status, refresh])

  const refreshList = () => {
    setLoading(true)
    setListError('')
    setRefresh((value) => value + 1)
  }

  const handleVerify = async (provider) => {
    setBusyProviderId(provider.id)
    try {
      await api.patch(`/admin/providers/${provider.id}/verify`)
      const name = provider.user?.name || provider.user?.username || 'Provider'
      toast.success(`${name} verified.`)
      refreshList()
    } catch (error) {
      toast.error(getErrorMessage(error, 'Unable to verify this provider.'))
    } finally {
      setBusyProviderId('')
    }
  }

  const closeRejectModal = () => {
    if (rejecting) return
    setRejectProvider(null)
    setReason('')
    setRejectError('')
  }

  const handleReject = async (event) => {
    event.preventDefault()
    if (!rejectProvider) return

    const trimmedReason = reason.trim()
    if (!trimmedReason) {
      setRejectError('Enter a reason for rejecting this application.')
      return
    }

    setRejecting(true)
    setRejectError('')
    try {
      await api.patch(`/admin/providers/${rejectProvider.id}/reject`, { reason: trimmedReason })
      const name = rejectProvider.user?.name || rejectProvider.user?.username || 'Provider'
      setRejectProvider(null)
      setReason('')
      toast.success(`${name} rejected.`)
      refreshList()
    } catch (error) {
      const message = getErrorMessage(error, 'Unable to reject this provider.')
      setRejectError(message)
      toast.error(message)
    } finally {
      setRejecting(false)
    }
  }

  const retryLoading = () => {
    setLoading(true)
    setListError('')
    setRefresh((value) => value + 1)
  }

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading">
        <div>
          <p className="dashboard-eyebrow">Administration</p>
          <h2 className="admin-page-title">Providers</h2>
          <p className="dashboard-muted-copy">
            Review provider applications and submitted documents.
          </p>
        </div>
      </header>

      <section className="admin-users-panel dashboard-glass-card" aria-label="Provider applications">
        <div className="admin-users-toolbar" role="group" aria-label="Filter providers by status">
          {providerStatuses.map((providerStatus) => (
            <button
              key={providerStatus}
              type="button"
              className={`admin-button ${status === providerStatus ? 'admin-button-primary' : 'admin-button-secondary'}`}
              aria-pressed={status === providerStatus}
              onClick={() => {
                if (status === providerStatus) return
                setStatus(providerStatus)
                setLoading(true)
                setListError('')
              }}
            >
              {providerStatus[0].toUpperCase() + providerStatus.slice(1)}
            </button>
          ))}
          <span className="admin-total-count">
            {providers.length} {providers.length === 1 ? 'provider' : 'providers'}
          </span>
        </div>

        {listError && (
          <div className="admin-feedback admin-feedback-error" role="alert">
            <span>{listError}</span>
            <button type="button" className="admin-text-button" onClick={retryLoading}>
              Try again
            </button>
          </div>
        )}

        <div className="admin-table-wrap">
          {loading && <p className="sr-only" role="status">Loading providers</p>}
          <table className="admin-user-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Categories</th>
                <th scope="col">Areas</th>
                <th scope="col">Bio</th>
                <th scope="col">Documents</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            {loading ? (
              <ProviderTableSkeleton />
            ) : listError ? (
              <tbody>
                <tr>
                  <td className="admin-empty-cell" colSpan={7}>
                    <div className="admin-empty-state">
                      <strong>Unable to load providers</strong>
                      <span>Use the retry control above to try again.</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            ) : providers.length ? (
              <tbody>
                {providers.map((provider) => {
                  const name = provider.user?.name || provider.user?.username || 'Provider'
                  const busy = busyProviderId === provider.id

                  return (
                    <tr className="admin-user-row" key={provider.id}>
                      <td className="admin-user-identity" data-label="Provider">
                        <div className="flex min-w-0 flex-col gap-1">
                          <strong>{name}</strong>
                          <span className="admin-user-email">{provider.user?.email || '—'}</span>
                        </div>
                      </td>
                      <td data-label="Categories">{provider.categories?.join(', ') || '—'}</td>
                      <td data-label="Areas">{provider.areas?.join(', ') || '—'}</td>
                      <td data-label="Bio">{provider.bio || '—'}</td>
                      <td data-label="Documents">
                        <div className="flex flex-col gap-1">
                          {(provider.documents || []).map((document, index) => {
                            const url = getDocumentUrl(document.url)
                            return url ? (
                              <a
                                key={`${document.name}-${index}`}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {document.name}
                              </a>
                            ) : (
                              <span key={`${document.name}-${index}`}>{document.name}</span>
                            )
                          })}
                          {!provider.documents?.length && '—'}
                        </div>
                      </td>
                      <td data-label="Status">
                        {provider.status === 'verified' ? (
                          <span className="dashboard-role-badge" data-role="verified">Verified</span>
                        ) : (
                          <span className="dashboard-role-badge">{provider.status}</span>
                        )}
                      </td>
                      <td className="admin-actions-cell" data-label="Actions">
                        {provider.status === 'pending' && (
                          <div className="admin-row-actions">
                            <button
                              type="button"
                              className="admin-button admin-button-primary"
                              disabled={busy}
                              onClick={() => handleVerify(provider)}
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              className="admin-button admin-button-danger"
                              disabled={busy}
                              onClick={() => {
                                setRejectProvider(provider)
                                setRejectError('')
                              }}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            ) : (
              <tbody>
                <tr>
                  <td className="admin-empty-cell" colSpan={7}>
                    <div className="admin-empty-state">
                      <strong>No {status} providers</strong>
                      <span>Provider applications with this status will appear here.</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>
      </section>

      {rejectProvider && (
        <AdminModal
          title="Reject provider application"
          description={`Provide a reason for rejecting ${rejectProvider.user?.name || rejectProvider.user?.username || 'this provider'}.`}
          onClose={closeRejectModal}
        >
          <form className="admin-modal-form" onSubmit={handleReject}>
            <label className="admin-form-field">
              Reason
              <input
                type="text"
                value={reason}
                maxLength={500}
                autoComplete="off"
                data-modal-autofocus
                onChange={(event) => setReason(event.target.value)}
                aria-invalid={Boolean(rejectError)}
                aria-describedby={rejectError ? 'provider-reject-error' : undefined}
              />
            </label>
            {rejectError && (
              <p id="provider-reject-error" className="admin-feedback admin-feedback-error" role="alert">
                {rejectError}
              </p>
            )}
            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-button admin-button-secondary"
                disabled={rejecting}
                onClick={closeRejectModal}
              >
                Cancel
              </button>
              <button type="submit" className="admin-button admin-button-danger" disabled={rejecting}>
                {rejecting ? 'Rejecting…' : 'Reject provider'}
              </button>
            </div>
          </form>
        </AdminModal>
      )}
    </div>
  )
}

export default AdminProviders
