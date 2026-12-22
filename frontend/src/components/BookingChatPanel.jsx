import { Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/axios.js'
import { useSocket } from '../context/useSocket.js'
import { formatDateTime } from '../utils/roles.js'

function getMessageId(message) {
  return message?.id || message?._id || ''
}

function getSenderId(sender) {
  if (!sender) return ''
  if (typeof sender !== 'object') return String(sender)
  return String(sender.id || sender._id || '')
}

function appendUniqueMessage(messages, incoming) {
  const incomingId = getMessageId(incoming)
  if (!incomingId) return [...messages, incoming]

  if (messages.some((message) => getMessageId(message) === incomingId)) {
    return messages
  }
  return [...messages, incoming]
}

export default function BookingChatPanel({ bookingId, providerAssigned, status, className = '' }) {
  const { socket } = useSocket()
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef(null)

  const loadMessages = useCallback(async () => {
    if (!bookingId || !providerAssigned) return
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(`/bookings/${bookingId}/messages`)
      setMessages(Array.isArray(data?.messages) ? data.messages : [])
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load chat history.')
    } finally {
      setLoading(false)
    }
  }, [bookingId, providerAssigned])

  useEffect(() => {
    loadMessages()
  }, [loadMessages])

  useEffect(() => {
    if (!socket || !bookingId || !providerAssigned) return undefined

    const handleMessage = (payload) => {
      if (payload?.bookingId !== bookingId || !payload?.message) return
      setMessages((current) => appendUniqueMessage(current, payload.message))
    }

    socket.on('message:new', handleMessage)
    return () => {
      socket.off('message:new', handleMessage)
    }
  }, [socket, bookingId, providerAssigned])

  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [messages])

  if (!providerAssigned) return null

  const readOnly = status === 'Completed' || status === 'Cancelled'

  const handleSubmit = async (event) => {
    event.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || sending || readOnly) return

    setSending(true)
    setError('')
    try {
      const { data } = await api.post(`/bookings/${bookingId}/messages`, { text: trimmed })
      const sentMessage = data?.chatMessage
      if (sentMessage) {
        setMessages((current) => appendUniqueMessage(current, sentMessage))
      }
      setText('')
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to send message.')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className={`booking-chat-panel dashboard-glass-card ${className}`}>
      <div className="dashboard-section-heading">
        <div>
          <p className="dashboard-eyebrow">Booking chat</p>
          <h2>Messages</h2>
        </div>
        {readOnly && <span className="dashboard-period-label">Read-only</span>}
      </div>

      {loading ? (
        <p className="booking-chat-state" role="status">Loading messages…</p>
      ) : (
        <div className="booking-chat-list" ref={listRef} aria-live="polite">
          {messages.length ? messages.map((message) => (
            <article className="booking-chat-message" key={getMessageId(message) || `${getSenderId(message.sender)}-${message.createdAt}`}>
              <div className="booking-chat-message-meta">
                <strong>{message.sender?.name || message.sender?.username || 'Participant'}</strong>
                {message.createdAt && <time>{formatDateTime(message.createdAt)}</time>}
              </div>
              <p>{message.text}</p>
            </article>
          )) : (
            <p className="booking-chat-state">No messages yet.</p>
          )}
        </div>
      )}

      {error && (
        <p className="admin-feedback admin-feedback-error" role="alert">{error}</p>
      )}

      {!readOnly && (
        <form className="booking-chat-form" onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor={`booking-chat-input-${bookingId}`}>Message</label>
          <textarea
            id={`booking-chat-input-${bookingId}`}
            value={text}
            maxLength={1000}
            rows={2}
            placeholder="Write a message…"
            disabled={sending}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="booking-chat-form-footer">
            <span>{text.length}/1000</span>
            <button
              type="submit"
              className="admin-button admin-button-primary"
              disabled={sending || !text.trim()}
            >
              <Send size={15} aria-hidden="true" />
              {sending ? 'Sending…' : 'Send'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
