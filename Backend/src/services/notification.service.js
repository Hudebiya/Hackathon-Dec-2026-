import Notification from "../models/Notification.model.js"
import ProviderProfile from "../models/ProviderProfile.model.js"
import { extractId, normalizeRole } from "../middlewares/rbac.middleware.js"
import { safeEmitToUser } from "../socket/index.js"

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function toNotificationPayload(doc) {
  return {
    id: doc._id.toString(),
    user: extractId(doc.user),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    booking: doc.booking ? extractId(doc.booking) : null,
    read: Boolean(doc.read),
    createdAt: doc.createdAt ?? new Date(),
  }
}

/**
 * Create a Notification document for a user and emit notification:new if Socket.IO is active.
 */
async function createAndEmitNotification({ userId, type, title, message, bookingId = null }) {
  if (!userId) return null
  const created = await Notification.create({
    user: userId,
    type,
    title,
    message,
    booking: bookingId || null,
    read: false,
  })
  const notification = toNotificationPayload(created)
  safeEmitToUser(userId, "notification:new", { notification })
  return notification
}

/**
 * Notify verified providers whose categories and areas match a newly created booking.
 */
async function notifyBookingCreated({ booking, serviceName }) {
  const bookingId = extractId(booking._id || booking.id)
  const customerId = extractId(booking.customer)
  const area = String(booking.area || "").trim()
  const areaMatcher = new RegExp(`^${escapeRegex(area)}$`, "i")

  const matchingProviders = await ProviderProfile.find({
    status: "verified",
    categories: booking.category,
    areas: areaMatcher,
  }).select("user")

  const label = serviceName || "service"
  const eventPayload = {
    booking: {
      id: bookingId,
      trackingNumber: booking.trackingNumber,
      category: booking.category,
      area: booking.area,
      status: booking.status,
      price: booking.price,
      scheduledAt: booking.scheduledAt,
      service: booking.service,
    },
  }

  for (const profile of matchingProviders) {
    const providerUserId = extractId(profile.user)
    if (!providerUserId || providerUserId === customerId) continue

    safeEmitToUser(providerUserId, "booking:new", eventPayload)
    await createAndEmitNotification({
      userId: providerUserId,
      type: "booking:new",
      title: "New matching job",
      message: `${booking.trackingNumber} (${label}) is available in ${booking.area}.`,
      bookingId,
    })
  }
}

/**
 * Emit booking:status to customer and assigned provider, and notify the other party.
 */
async function notifyBookingStatusChanged({ booking, previousStatus, nextStatus, actorRole }) {
  const bookingId = extractId(booking._id || booking.id)
  const customerId = extractId(booking.customer)
  const providerId = extractId(booking.provider)
  const normalizedActor = normalizeRole(actorRole)

  const eventPayload = {
    bookingId,
    trackingNumber: booking.trackingNumber,
    previousStatus,
    status: nextStatus,
    booking,
  }

  if (customerId) {
    safeEmitToUser(customerId, "booking:status", eventPayload)
  }
  if (providerId) {
    safeEmitToUser(providerId, "booking:status", eventPayload)
  }

  const recipientIds = new Set()
  if (normalizedActor === "provider" && customerId) {
    recipientIds.add(customerId)
  } else if (normalizedActor === "customer" && providerId) {
    recipientIds.add(providerId)
  } else if (normalizedActor === "admin") {
    if (customerId) recipientIds.add(customerId)
    if (providerId) recipientIds.add(providerId)
  }

  for (const userId of recipientIds) {
    await createAndEmitNotification({
      userId,
      type: "booking:status",
      title: `Booking ${nextStatus}`,
      message: `${booking.trackingNumber} moved from ${previousStatus} to ${nextStatus}.`,
      bookingId,
    })
  }
}

/**
 * Notify customer and assigned provider when a booking payment succeeds.
 */
async function notifyBookingPaid({ booking, payment }) {
  const bookingId = extractId(booking._id || booking.id)
  const customerId = extractId(booking.customer)
  const providerId = extractId(booking.provider)

  if (customerId) {
    await createAndEmitNotification({
      userId: customerId,
      type: "payment:success",
      title: "Payment confirmed",
      message: `Paid PKR ${payment.amount} for ${booking.trackingNumber} (Receipt ${payment.receiptNumber}).`,
      bookingId,
    })
  }
  if (providerId) {
    await createAndEmitNotification({
      userId: providerId,
      type: "payment:success",
      title: "Booking paid",
      message: `Customer completed payment for ${booking.trackingNumber}.`,
      bookingId,
    })
  }
}

export {
  createAndEmitNotification,
  notifyBookingCreated,
  notifyBookingPaid,
  notifyBookingStatusChanged,
  toNotificationPayload,
}
