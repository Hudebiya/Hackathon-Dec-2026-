import { Server } from "socket.io"
import jwt from "jsonwebtoken"
import { frontendOrigin } from "../config/frontend.js"
import { normalizeRole } from "../middlewares/rbac.middleware.js"

let ioInstance = null

function getSocketAllowedOrigins() {
  const configuredClientUrls = process.env.CLIENT_URL
    ?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean) ?? []
  const clientUrls = [...new Set([
    ...configuredClientUrls,
    ...(frontendOrigin ? [frontendOrigin] : []),
  ])]
  if (!configuredClientUrls.length && process.env.NODE_ENV !== "production") {
    if (!clientUrls.includes("http://localhost:5173")) {
      clientUrls.push("http://localhost:5173")
    }
  }
  return clientUrls
}

function extractSocketToken(socket) {
  const authToken = socket.handshake?.auth?.token
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, "").trim()
  }
  const header = socket.handshake?.headers?.authorization
  if (typeof header === "string") {
    const match = header.match(/^Bearer\s+(\S+)$/i)
    if (match?.[1]) return match[1]
  }
  return null
}

/**
 * Socket.IO authentication middleware using the REST JWT secret.
 */
function socketAuthMiddleware(socket, next) {
  const token = extractSocketToken(socket)
  if (!token) {
    return next(new Error("Unauthorized"))
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY)
    socket.user = decoded
    return next()
  } catch {
    return next(new Error("Invalid Token"))
  }
}

/**
 * Initialize Socket.IO on the HTTP server (local server.js only).
 */
function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: getSocketAllowedOrigins(),
      credentials: true,
    },
  })

  ioInstance.use(socketAuthMiddleware)

  ioInstance.on("connection", (socket) => {
    const userId = socket.user?.id ? String(socket.user.id) : null
    if (userId) {
      socket.join(`user:${userId}`)
    }
    const role = normalizeRole(socket.user?.role)
    if (role === "provider") {
      socket.join("role:provider")
    }
  })

  return ioInstance
}

function getIO() {
  return ioInstance
}

function setIOForTest(mockIO) {
  ioInstance = mockIO
}

/**
 * Safely emit an event to a user room; no-op when Socket.IO is not initialized.
 */
function safeEmitToUser(userId, event, payload) {
  if (!ioInstance || !userId || !event) return false
  ioInstance.to(`user:${String(userId)}`).emit(event, payload)
  return true
}

/**
 * Safely emit an event to an arbitrary room; no-op when Socket.IO is not initialized.
 */
function safeEmitToRoom(room, event, payload) {
  if (!ioInstance || !room || !event) return false
  ioInstance.to(room).emit(event, payload)
  return true
}

export {
  getIO,
  getSocketAllowedOrigins,
  initSocket,
  safeEmitToRoom,
  safeEmitToUser,
  setIOForTest,
  socketAuthMiddleware,
}
