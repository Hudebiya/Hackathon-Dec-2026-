import { Camera, Eye, EyeOff, KeyRound, Mail, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import api from '../api/axios.js'
import PasswordStrength from '../components/auth/PasswordStrength.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import { useToast } from '../components/toast/useToast.js'
import { profileFields } from '../config/brand.js'
import { useAuth } from '../context/useAuth.js'
import { normalizeRole } from '../utils/roles.js'
import './Profile.css'

const MAX_AVATAR_SIZE = 2 * 1024 * 1024
const ACCEPTED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function getErrorMessage(error, fallback) {
  const message = error?.response?.data?.message
  return typeof message === 'string' && message ? message : fallback
}

function createProfileValues(user) {
  return Object.fromEntries(
    profileFields.map(({ key }) => [
      key,
      String(key === 'name' ? (user?.name || user?.username || '') : (user?.[key] || '')),
    ])
  )
}

function formatMemberSince(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long' }).format(date)
}

function resizeAvatar(file) {
  return new Promise((resolve, reject) => {
    const sourceUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      try {
        const scale = Math.min(1, 512 / image.naturalWidth, 512 / image.naturalHeight)
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Unable to prepare this image.')
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(sourceUrl)
          if (!blob) {
            reject(new Error('Unable to prepare this image.'))
            return
          }
          resolve(blob)
        }, 'image/jpeg', 0.85)
      } catch (error) {
        URL.revokeObjectURL(sourceUrl)
        reject(error)
      }
    }
    image.onerror = () => {
      URL.revokeObjectURL(sourceUrl)
      reject(new Error('Unable to read this image.'))
    }
    image.src = sourceUrl
  })
}

function Profile() {
  const { user, updateUser, hasPassword } = useAuth()
  const toast = useToast()
  const avatarInputRef = useRef(null)
  const [values, setValues] = useState(() => createProfileValues(user))
  const [avatarPreview, setAvatarPreview] = useState('')
  const [avatarError, setAvatarError] = useState('')
  const [profileError, setProfileError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingAvatar, setSavingAvatar] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [showPasswords, setShowPasswords] = useState(false)
  const [passwordValues, setPasswordValues] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const displayName = user?.name || user?.username || 'Workspace member'
  const role = normalizeRole(user?.role)
  const roleLabel = role[0].toUpperCase() + role.slice(1)

  useEffect(() => {
    if (!avatarPreview) return undefined
    return () => URL.revokeObjectURL(avatarPreview)
  }, [avatarPreview])

  const handleProfileChange = (event) => {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
  }

  const handleProfileSubmit = async (event) => {
    event.preventDefault()
    setProfileError('')
    setSavingProfile(true)
    try {
      const { data } = await api.patch('/profile', values)
      if (!data?.user) throw new Error('The server did not return the updated profile.')
      updateUser(data.user)
      setValues(createProfileValues(data.user))
      toast.success('Profile updated.')
    } catch (error) {
      const message = getErrorMessage(error, error?.message || 'Unable to update your profile.')
      setProfileError(message)
      toast.error(message)
    } finally {
      setSavingProfile(false)
    }
  }

  const handleAvatarSelection = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setAvatarError('')

    if (!ACCEPTED_AVATAR_TYPES.has(file.type)) {
      const message = 'Choose a JPG, PNG, or WebP image.'
      setAvatarError(message)
      toast.error(message)
      event.target.value = ''
      return
    }
    if (file.size > MAX_AVATAR_SIZE) {
      const message = 'Choose an image that is 2 MB or smaller.'
      setAvatarError(message)
      toast.error(message)
      event.target.value = ''
      return
    }

    setSavingAvatar(true)
    try {
      const resizedImage = await resizeAvatar(file)
      setAvatarPreview(URL.createObjectURL(resizedImage))
      const formData = new FormData()
      formData.append('avatar', resizedImage, 'avatar.jpg')
      const { data } = await api.post('/profile/avatar', formData)
      if (!data?.user) throw new Error('The server did not return the updated profile.')
      updateUser(data.user)
      setAvatarPreview('')
      toast.success('Profile photo updated.')
    } catch (error) {
      const message = getErrorMessage(error, error?.message || 'Unable to upload your photo.')
      setAvatarError(message)
      setAvatarPreview('')
      toast.error(message)
    } finally {
      setSavingAvatar(false)
      event.target.value = ''
    }
  }

  const handleRemoveAvatar = async () => {
    setAvatarError('')
    setSavingAvatar(true)
    try {
      const { data } = await api.delete('/profile/avatar')
      if (!data?.user) throw new Error('The server did not return the updated profile.')
      updateUser(data.user)
      setAvatarPreview('')
      toast.success('Profile photo removed.')
    } catch (error) {
      const message = getErrorMessage(error, error?.message || 'Unable to remove your photo.')
      setAvatarError(message)
      toast.error(message)
    } finally {
      setSavingAvatar(false)
    }
  }

  const handlePasswordChange = (event) => {
    const { name, value } = event.target
    setPasswordValues((current) => ({ ...current, [name]: value }))
  }

  const handlePasswordSubmit = async (event) => {
    event.preventDefault()
    setPasswordError('')
    if (passwordValues.newPassword.length < 8) {
      const message = 'Your new password must be at least 8 characters.'
      setPasswordError(message)
      toast.error(message)
      return
    }
    if (passwordValues.newPassword !== passwordValues.confirmPassword) {
      const message = 'The new password and confirmation do not match.'
      setPasswordError(message)
      toast.error(message)
      return
    }

    setSavingPassword(true)
    try {
      await api.patch('/profile/password', {
        currentPassword: passwordValues.currentPassword,
        newPassword: passwordValues.newPassword,
      })
      setPasswordValues({ currentPassword: '', newPassword: '', confirmPassword: '' })
      toast.success('Password changed.')
    } catch (error) {
      const message = getErrorMessage(error, 'Unable to change your password.')
      setPasswordError(message)
      toast.error(message)
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <div className="profile-page">
      <section className="profile-header-card dashboard-glass-card" aria-labelledby="profile-name">
        <div className="profile-avatar-wrap">
          <UserAvatar
            name={displayName}
            src={avatarPreview || user?.avatar}
            className="profile-avatar"
          />
          <button
            className="profile-camera-button"
            type="button"
            aria-label="Choose a profile photo"
            disabled={savingAvatar}
            onClick={() => avatarInputRef.current?.click()}
          >
            <Camera size={17} aria-hidden="true" />
          </button>
          <input
            ref={avatarInputRef}
            className="profile-file-input"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            aria-label="Profile photo file"
            onChange={handleAvatarSelection}
          />
        </div>
        <div className="profile-identity">
          <p className="dashboard-eyebrow">Your account</p>
          <h2 id="profile-name">{displayName}</h2>
          <span className="dashboard-role-badge" data-role={role}>
            <ShieldCheck size={12} aria-hidden="true" />
            {roleLabel}
          </span>
          <div className="profile-meta">
            <span><Mail size={15} aria-hidden="true" />{user?.email || '—'}</span>
            <span><span className="profile-meta-label">Member since</span>{formatMemberSince(user?.createdAt)}</span>
          </div>
          <div className="profile-photo-actions">
            <button
              className="profile-text-button"
              type="button"
              disabled={savingAvatar || !user?.avatar}
              onClick={handleRemoveAvatar}
            >
              Remove photo
            </button>
            {savingAvatar && <span className="profile-upload-status" role="status">Saving photo…</span>}
          </div>
          {avatarError && <p className="profile-error" role="alert">{avatarError}</p>}
        </div>
      </section>

      <div className="profile-card-grid">
        <section className="profile-card dashboard-glass-card" aria-labelledby="profile-details-title">
          <div className="profile-card-heading">
            <div>
              <p className="dashboard-eyebrow">Personal details</p>
              <h2 id="profile-details-title">Edit profile</h2>
            </div>
          </div>
          <form className="profile-form" onSubmit={handleProfileSubmit}>
            <div className="profile-fields">
              {profileFields.map(({ key, label, type, placeholder, maxLength }) => (
                <div
                  className={`profile-field${key === 'bio' ? ' profile-field-bio' : ''}`}
                  key={key}
                >
                  <label htmlFor={`profile-${key}`}>{label}</label>
                  {type === 'textarea' ? (
                    <textarea
                      id={`profile-${key}`}
                      name={key}
                      value={values[key] || ''}
                      onChange={handleProfileChange}
                      placeholder={placeholder}
                      maxLength={maxLength}
                      rows={4}
                      aria-describedby={`profile-${key}-count`}
                    />
                  ) : (
                    <input
                      id={`profile-${key}`}
                      name={key}
                      type={type}
                      value={values[key] || ''}
                      onChange={handleProfileChange}
                      placeholder={placeholder}
                      maxLength={maxLength}
                      minLength={key === 'name' ? 3 : undefined}
                      required={key === 'name'}
                      autoComplete={key === 'name' ? 'name' : key === 'phone' ? 'tel' : 'address-level2'}
                    />
                  )}
                  {key === 'bio' && (
                    <span id={`profile-${key}-count`} className="profile-character-count" aria-live="polite">
                      {(values[key] || '').length}/{maxLength}
                    </span>
                  )}
                </div>
              ))}
            </div>
            {profileError && <p className="profile-error" role="alert">{profileError}</p>}
            <div className="profile-form-actions">
              <button className="profile-primary-button" type="submit" disabled={savingProfile}>
                {savingProfile ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </section>

        <section className="profile-card dashboard-glass-card" aria-labelledby="profile-password-title">
          <div className="profile-card-heading">
            <div>
              <p className="dashboard-eyebrow">Account security</p>
              <h2 id="profile-password-title">Change password</h2>
            </div>
            <KeyRound size={19} aria-hidden="true" />
          </div>
          {hasPassword ? (
            <form className="profile-form profile-password-form" onSubmit={handlePasswordSubmit}>
              {[
                { key: 'currentPassword', label: 'Current password', autoComplete: 'current-password' },
                { key: 'newPassword', label: 'New password', autoComplete: 'new-password' },
                { key: 'confirmPassword', label: 'Confirm new password', autoComplete: 'new-password' },
              ].map(({ key, label, autoComplete }) => (
                <div className="profile-field" key={key}>
                  <label htmlFor={`profile-${key}`}>{label}</label>
                  <div className="profile-password-input-wrap">
                    <input
                      id={`profile-${key}`}
                      name={key}
                      type={showPasswords ? 'text' : 'password'}
                      value={passwordValues[key]}
                      onChange={handlePasswordChange}
                      autoComplete={autoComplete}
                      required
                      minLength={key === 'newPassword' || key === 'confirmPassword' ? 8 : undefined}
                    />
                    <button
                      className="profile-password-toggle"
                      type="button"
                      aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                      onClick={() => setShowPasswords((visible) => !visible)}
                    >
                      {showPasswords ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              ))}
              <PasswordStrength password={passwordValues.newPassword} />
              {passwordError && <p className="profile-error" role="alert">{passwordError}</p>}
              <div className="profile-form-actions">
                <button className="profile-primary-button" type="submit" disabled={savingPassword}>
                  {savingPassword ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </form>
          ) : (
            <p className="profile-google-note">
              This account uses Google sign-in and does not have a password to change.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}

export default Profile
