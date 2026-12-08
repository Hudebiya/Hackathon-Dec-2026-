import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import api from '../api/axios.js'
import { useToast } from '../components/toast/useToast.js'
import { SocketContext } from './socket-context.js'
import { useAuth } from './useAuth.js'

function getSocketOrigin() {
  const configured = (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/, '')
  return configured || 'http://localhost:3000'
}

export function SocketProvider({ children }) {
  const { token, user } = useAuth()
  const toast = useToast()
  const [socket, setSocket] = useState(null)
  const [connected, setConnected] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [lastBookingEvent, setLastBookingEvent] = useState(null)
  const [lastStatusEvent, setLastStatusEvent] = useState(null)
  const [lastNotification, setLastNotification] = useState(null)
  const toastRef = useRef(toast)

  useEffect(() => {
    toastRef.current = toast
  }, [toast])

  const refreshUnreadCount = useCallback(async () => {
    if (!token) {
      setUnreadCount(0)
      return 0
    }
    try {
      const { data } = await api.get('/notifications/unread-count')
      const count = Number(data?.unreadCount) || 0
      setUnreadCount(count)
      return count
    } catch (error) {
      toastRef.current?.error(error.response?.data?.message || 'Unable to load unread notifications.')
      throw error
    }
  }, [token])

  const hasSession = Boolean(token && user)

  useEffect(() => {
    if (!hasSession) {
      return undefined
    }

    let active = true

    refreshUnreadCount().catch(() => {})

    const client = io(getSocketOrigin(), {
      auth: { token },
      withCredentials: true,
      autoConnect: true,
      reconnectionAttempts: 5,
    })

    client.on('connect', () => {
      if (active) {
        setSocket(client)
        setConnected(true)
      }
    })

    client.on('disconnect', () => {
      if (active) setConnected(false)
    })

    client.on('booking:new', (payload) => {
      if (!active) return
      setLastBookingEvent({ ...payload, receivedAt: Date.now() })
      const tracking = payload?.booking?.trackingNumber || 'New booking'
      const area = payload?.booking?.area ? ` in ${payload.booking.area}` : ''
      toastRef.current?.info(`New job request: ${tracking}${area}`)
    })

    client.on('booking:status', (payload) => {
      if (!active) return
      setLastStatusEvent({ ...payload, receivedAt: Date.now() })
      const tracking = payload?.trackingNumber || payload?.booking?.trackingNumber || 'Booking'
      const status = payload?.status || payload?.booking?.status || 'updated'
      toastRef.current?.success(`${tracking} is now ${status}`)
    })

    client.on('notification:new', (payload) => {
      if (!active) return
      setLastNotification({ ...payload, receivedAt: Date.now() })
      setUnreadCount((count) => count + 1)
    })

    return () => {
      active = false
      client.disconnect()
    }
  }, [hasSession, token, refreshUnreadCount])

  const value = useMemo(
    () => ({
      socket: hasSession ? socket : null,
      connected: hasSession ? connected : false,
      unreadCount: hasSession ? unreadCount : 0,
      setUnreadCount,
      refreshUnreadCount,
      lastBookingEvent: hasSession ? lastBookingEvent : null,
      lastStatusEvent: hasSession ? lastStatusEvent : null,
      lastNotification: hasSession ? lastNotification : null,
    }),
    [hasSession, socket, connected, unreadCount, refreshUnreadCount, lastBookingEvent, lastStatusEvent, lastNotification]
  )

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
}
