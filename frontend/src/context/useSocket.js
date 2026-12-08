import { useContext } from 'react'
import { SocketContext } from './socket-context.js'

export function useSocket() {
  const context = useContext(SocketContext)
  if (!context) {
    return {
      socket: null,
      connected: false,
      unreadCount: 0,
      setUnreadCount: () => {},
      refreshUnreadCount: async () => 0,
      lastBookingEvent: null,
      lastStatusEvent: null,
      lastNotification: null,
    }
  }
  return context
}
