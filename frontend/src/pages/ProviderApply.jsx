import { FileText, ShieldAlert, ShieldCheck, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import api from '../api/axios.js'
import { useToast } from '../components/toast/useToast.js'
import { formatDateTime, getStatusToneStyle } from '../utils/roles.js'
import './Admin.css'

const MAX_FILES = 3
const MAX_FILE_BYTES = 2 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'])

function ProviderApply() {
  const toast = useToast()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selectedFiles, setSelectedFiles] = useState([])
  const [fileError, setFileError] = useState('')
  const [submitError, setSubmitError] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      categories: ['home'],
      areasText: '',
      bio: '',
    },
  })

  useEffect(() => {
    let active = true
    api.get('/providers/me')
      .then(({ data }) => {
        if (!active) return
        const existing = data?.provider || null
        setProfile(existing)
        if (existing) {
          reset({
            categories: existing.categories || [],
            areasText: (existing.areas || []).join(', '),
            bio: existing.bio || '',
          })
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Unable to load provider application.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [reset, toast])

  const handleFileChange = (event) => {
    setFileError('')
    const files = Array.from(event.target.files || [])
    if (files.length > MAX_FILES) {
      setFileError('You can upload at most 3 documents.')
      setSelectedFiles([])
      return
    }
    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setFileError(`${file.name} must be a PDF, JPG, or PNG file.`)
        setSelectedFiles([])
        return
      }
      if (file.size > MAX_FILE_BYTES) {
        setFileError(`${file.name} exceeds the 2 MB limit.`)
        setSelectedFiles([])
        return
      }
    }
    setSelectedFiles(files)
  }

  const onSubmit = async (values) => {
    setSubmitError('')
    if (fileError) return

    const categories = Array.isArray(values.categories)
      ? values.categories.filter(Boolean)
      : values.categories
        ? [values.categories]
        : []
    const areas = String(values.areasText || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)

    if (!categories.length) {
      setSubmitError('Select at least one category (home or health).')
      return
    }
    if (!areas.length) {
      setSubmitError('Enter at least one service area.')
      return
    }

    const formData = new FormData()
    formData.append('categories', JSON.stringify(categories))
    formData.append('areas', JSON.stringify(areas))
    formData.append('bio', (values.bio || '').trim())
    selectedFiles.forEach((file) => {
      formData.append('documents', file)
    })

    try {
      const { data } = await api.post('/providers/apply', formData)
      setProfile(data?.provider || null)
      setSelectedFiles([])
      toast.success(data?.message || 'Application submitted for review.')
    } catch (err) {
      const message = err.response?.data?.message || 'Unable to submit provider application.'
      setSubmitError(message)
      toast.error(message)
    }
  }

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">Provider Onboarding</p>
          <h2 className="admin-page-title">Application & Verification</h2>
          <p className="dashboard-muted-copy">
            Submit your service categories, coverage areas, and verification documents.
          </p>
        </div>
        {profile && (
          <span className="dashboard-role-badge" style={getStatusToneStyle(profile.status)}>
            {profile.status === 'verified' ? <ShieldCheck size={13} aria-hidden="true" /> : <ShieldAlert size={13} aria-hidden="true" />}
            Status: {profile.status}
          </span>
        )}
      </header>

      {profile?.status === 'rejected' && (
        <div className="admin-feedback admin-feedback-error" role="alert">
          <span>
            <strong>Application rejected:</strong> {profile.rejectReason || 'Please update your details and re-apply.'}
          </span>
        </div>
      )}

      {profile?.status === 'verified' && (
        <div className="admin-feedback admin-feedback-success" role="status">
          <span>Your profile is verified. Updating your details will return your status to pending for re-review.</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="admin-users-panel dashboard-glass-card lg:col-span-2">
          {loading ? (
            <p className="text-sm text-[var(--text-muted)]" role="status">Loading profile…</p>
          ) : (
            <form className="admin-modal-form" onSubmit={handleSubmit(onSubmit)} noValidate>
              <fieldset className="space-y-2">
                <legend className="text-xs font-bold text-[var(--text-muted)]">Service Categories</legend>
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--text)]">
                    <input
                      type="checkbox"
                      value="home"
                      {...register('categories', { required: 'Select at least one category.' })}
                    />
                    Home Services
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--text)]">
                    <input
                      type="checkbox"
                      value="health"
                      {...register('categories', { required: 'Select at least one category.' })}
                    />
                    Health Services
                  </label>
                </div>
                {errors.categories && <small className="text-[var(--danger)]">{errors.categories.message}</small>}
              </fieldset>

              <label className="admin-form-field">
                <span>Service Areas (comma-separated)</span>
                <input
                  type="text"
                  placeholder="Gulberg, DHA, Model Town"
                  {...register('areasText', { required: 'Enter at least one service area.' })}
                />
                {errors.areasText && <small className="text-[var(--danger)]">{errors.areasText.message}</small>}
              </label>

              <label className="admin-form-field">
                <span>Bio / Experience</span>
                <textarea
                  rows={3}
                  className="w-full rounded-[0.75rem] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface-raised)_72%,transparent)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)]"
                  placeholder="Briefly describe your certifications and years of experience..."
                  {...register('bio', { maxLength: { value: 500, message: 'Bio must be 500 characters or fewer.' } })}
                />
                {errors.bio && <small className="text-[var(--danger)]">{errors.bio.message}</small>}
              </label>

              <label className="admin-form-field">
                <span>Verification Documents (up to 3 · PDF, JPG, PNG · max 2 MB each)</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={handleFileChange}
                />
                {selectedFiles.length > 0 && (
                  <small className="text-[var(--text-muted)]">
                    Selected: {selectedFiles.map((f) => f.name).join(', ')}
                  </small>
                )}
                {fileError && <small className="text-[var(--danger)]">{fileError}</small>}
              </label>

              {submitError && <p className="admin-feedback admin-feedback-error" role="alert">{submitError}</p>}

              <div className="admin-modal-actions">
                <button type="submit" className="admin-button admin-button-primary" disabled={isSubmitting}>
                  <Upload size={16} aria-hidden="true" />
                  {isSubmitting ? 'Submitting…' : profile ? 'Update application' : 'Submit application'}
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="dashboard-glass-card space-y-4 p-5">
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-eyebrow">Uploaded files</p>
              <h2>Documents</h2>
            </div>
          </div>

          {profile?.documents?.length ? (
            <ul className="space-y-2.5 text-sm">
              {profile.documents.map((doc, idx) => (
                <li key={`${doc.url}-${idx}`} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <FileText size={15} className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
                    <span className="truncate text-xs text-[var(--text)]">{doc.name}</span>
                  </span>
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 text-xs font-semibold text-[var(--primary)] underline"
                  >
                    Open
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dashboard-muted-copy">No documents uploaded yet.</p>
          )}

          {profile?.reviewedAt && (
            <p className="text-xs text-[var(--text-muted)]">
              Last reviewed: {formatDateTime(profile.reviewedAt)}
            </p>
          )}
        </section>
      </div>
    </div>
  )
}

export default ProviderApply
