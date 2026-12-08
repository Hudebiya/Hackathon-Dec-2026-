import ProviderProfile from "../models/ProviderProfile.model.js"

/**
 * Normalize legacy "user" role to "customer" and lowercase role names.
 */
function normalizeRole(role) {
  const normalized = String(role || "").trim().toLowerCase()
  if (normalized === "user") return "customer"
  return normalized
}

/**
 * Extract a string ID from an ObjectId, string, or populated document.
 */
function extractId(value) {
  if (!value) return null
  if (typeof value === "string") return value
  if (typeof value === "object" && value._id) return value._id.toString()
  if (typeof value.toString === "function") return value.toString()
  return null
}

/**
 * Express middleware enforcing that req.user has one of the allowed roles.
 */
function requireRole(...roles) {
  const allowed = new Set(roles.map(normalizeRole))
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" })
    }
    const userRole = normalizeRole(req.user.role)
    if (!allowed.has(userRole)) {
      return res.status(403).json({ message: "Forbidden" })
    }
    return next()
  }
}

/**
 * Check whether a user owns, is assigned to, or administers a booking.
 */
function canAccessBooking(user, booking) {
  if (!user || !booking) return false
  const role = normalizeRole(user.role)
  if (role === "admin") return true

  const userId = extractId(user.id || user._id)
  if (!userId) return false

  const customerId = extractId(booking.customer)
  if (role === "customer" && customerId === userId) return true

  const providerId = extractId(booking.provider)
  if (role === "provider" && providerId && providerId === userId) return true

  return false
}

/**
 * Middleware factory verifying booking ownership/access on req.booking or by loading via Booking model.
 */
function requireBookingAccess(BookingModel) {
  return async (req, res, next) => {
    try {
      const booking = req.booking || await BookingModel.findById(req.params.id)
      if (!booking) {
        return res.status(404).json({ message: "Booking not found." })
      }
      if (!canAccessBooking(req.user, booking)) {
        return res.status(403).json({ message: "Forbidden" })
      }
      req.booking = booking
      return next()
    } catch {
      return res.status(500).json({ message: "Unable to verify booking access." })
    }
  }
}

/**
 * Middleware ensuring the authenticated provider has a verified ProviderProfile.
 */
async function requireVerifiedProvider(req, res, next) {
  try {
    if (normalizeRole(req.user?.role) !== "provider") {
      return res.status(403).json({ message: "Forbidden" })
    }
    const profile = await ProviderProfile.findOne({ user: req.user.id })
    if (!profile || profile.status !== "verified") {
      return res.status(403).json({ message: "Only verified providers can perform this action." })
    }
    req.providerProfile = profile
    return next()
  } catch {
    return res.status(500).json({ message: "Unable to verify provider status." })
  }
}

export {
  canAccessBooking,
  extractId,
  normalizeRole,
  requireBookingAccess,
  requireRole,
  requireVerifiedProvider,
}
