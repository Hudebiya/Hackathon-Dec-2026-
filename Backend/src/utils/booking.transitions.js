import { BOOKING_STATUSES } from "../models/Booking.model.js"
import { extractId, normalizeRole } from "../middlewares/rbac.middleware.js"

const PROVIDER_TRANSITIONS = Object.freeze({
  "Requested": "Accepted",
  "Accepted": "On the way",
  "On the way": "In Progress",
  "In Progress": "Completed",
})

const CANCELLABLE_STATUSES = new Set(["Requested", "Accepted"])

/**
 * Evaluate whether an actor can transition a booking to nextStatus.
 */
function evaluateBookingTransition({ booking, nextStatus, actor, providerProfile }) {
  if (!BOOKING_STATUSES.includes(nextStatus)) {
    return { allowed: false, status: 400, message: "Invalid booking status." }
  }

  const role = normalizeRole(actor?.role)
  const actorId = extractId(actor?.id || actor?._id)
  if (!actorId) {
    return { allowed: false, status: 401, message: "Unauthorized" }
  }

  if (role === "provider") {
    if (nextStatus === "Accepted") {
      if (!providerProfile || providerProfile.status !== "verified") {
        return { allowed: false, status: 403, message: "Only verified providers may accept bookings." }
      }
      if (booking.status !== "Requested") {
        return {
          allowed: false,
          status: 400,
          message: `Invalid status transition from ${booking.status} to ${nextStatus}.`,
        }
      }
      if (booking.provider) {
        return { allowed: false, status: 400, message: "Booking has already been accepted." }
      }
      if (Array.isArray(providerProfile.categories) && providerProfile.categories.length &&
          !providerProfile.categories.includes(booking.category)) {
        return { allowed: false, status: 403, message: "Booking category does not match your profile." }
      }
      if (Array.isArray(providerProfile.areas) && providerProfile.areas.length) {
        const bookingArea = String(booking.area || "").trim().toLowerCase()
        const matchesArea = providerProfile.areas.some(
          (area) => String(area || "").trim().toLowerCase() === bookingArea
        )
        if (!matchesArea) {
          return { allowed: false, status: 403, message: "Booking area does not match your service areas." }
        }
      }
      return { allowed: true, assignProvider: true }
    }

    if (["On the way", "In Progress", "Completed"].includes(nextStatus)) {
      const assignedProviderId = extractId(booking.provider)
      if (!assignedProviderId || assignedProviderId !== actorId) {
        return { allowed: false, status: 403, message: "Only the assigned provider can update this booking." }
      }
      if (PROVIDER_TRANSITIONS[booking.status] !== nextStatus) {
        return {
          allowed: false,
          status: 400,
          message: `Invalid status transition from ${booking.status} to ${nextStatus}.`,
        }
      }
      return { allowed: true, assignProvider: false }
    }

    return { allowed: false, status: 403, message: "Providers cannot set this booking status." }
  }

  if (role === "customer") {
    const customerId = extractId(booking.customer)
    if (!customerId || customerId !== actorId) {
      return { allowed: false, status: 403, message: "Forbidden" }
    }
    if (nextStatus !== "Cancelled") {
      return { allowed: false, status: 403, message: "Customers can only cancel bookings." }
    }
    if (!CANCELLABLE_STATUSES.has(booking.status)) {
      return {
        allowed: false,
        status: 400,
        message: "Bookings can only be cancelled from Requested or Accepted status.",
      }
    }
    return { allowed: true, assignProvider: false }
  }

  if (role === "admin") {
    if (nextStatus !== "Cancelled") {
      return { allowed: false, status: 403, message: "Admins can only cancel bookings." }
    }
    if (!CANCELLABLE_STATUSES.has(booking.status)) {
      return {
        allowed: false,
        status: 400,
        message: "Bookings can only be cancelled from Requested or Accepted status.",
      }
    }
    return { allowed: true, assignProvider: false }
  }

  return { allowed: false, status: 403, message: "Forbidden" }
}

export { CANCELLABLE_STATUSES, PROVIDER_TRANSITIONS, evaluateBookingTransition }
