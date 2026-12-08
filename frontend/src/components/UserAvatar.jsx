import { useState } from 'react'

function getInitials(name) {
  const parts = String(name || 'User').trim().split(/\s+/).filter(Boolean)
  return parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U'
}

function UserAvatar({ name, src, className = '' }) {
  const [failedSource, setFailedSource] = useState('')

  return (
    <span className={`user-avatar-frame ${className}`.trim()} aria-hidden="true">
      {src && failedSource !== src ? (
        <img
          src={src}
          alt=""
          onError={() => setFailedSource(src)}
        />
      ) : (
        getInitials(name)
      )}
    </span>
  )
}

export default UserAvatar
