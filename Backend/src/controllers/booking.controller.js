import mongoose from "mongoose"
import Booking, { BOOKING_STATUSES } from "../models/Booking.model.js"
import BookingStatusHistory from "../models/BookingStatusHistory.model.js"
import BookingMessage from "../models/BookingMessage.model.js"
import { generateTrackingNumber } from "../models/Counter.model.js"
import ProviderProfile from "../models/ProviderProfile.model.js"
import Service, { SERVICE_CATEGORIES } from "../models/Service.model.js"
import { canAccessBooking, extractId, normalizeRole } from "../middlewares/rbac.middleware.js"
import { createAndEmitNotification, notifyBookingCreated, notifyBookingStatusChanged } from "../services/notification.service.js"
import { safeEmitToUser } from "../socket/index.js"
import { evaluateBookingTransition } from "../utils/booking.transitions.js"
import { HttpError, isTransactionUnsupportedError, runInTransaction } from "../utils/transaction.js"

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null
  const num = Number(value)
  return Number.isSafeInteger(num) && num > 0 ? num : null
}

function toUserSummary(user) {
  if (!user || typeof user !== "object" || !user._id) {
    return user ? user.toString() : null
  }
  return {
    id: user._id.toString(),
    name: user.username,
    username: user.username,
    email: user.email,
    phone: user.phone || "",
    avatar: user.avatar || "",
    location: user.location || "",
  }
}

function toBookingResponse(booking) {
  const service = booking.service && typeof booking.service === "object" && booking.service._id
    ? {
        id: booking.service._id.toString(),
        name: booking.service.name,
        category: booking.service.category,
        basePrice: booking.service.basePrice,
      }
    : booking.service?.toString?.() || booking.service

  return {
    id: booking._id.toString(),
    trackingNumber: booking.trackingNumber,
    customer: toUserSummary(booking.customer),
    provider: booking.provider ? toUserSummary(booking.provider) : null,
    service,
    category: booking.category,
    area: booking.area,
    address: booking.address,
    scheduledAt: booking.scheduledAt,
    notes: booking.notes || "",
    status: booking.status,
    price: booking.price,
    paymentStatus: booking.paymentStatus,
    createdAt: booking.createdAt ?? null,
    updatedAt: booking.updatedAt ?? null,
  }
}

function toHistoryResponse(entry) {
  return {
    id: entry._id.toString(),
    booking: entry.booking?.toString?.() || entry.booking,
    status: entry.status,
    changedBy: toUserSummary(entry.changedBy),
    role: entry.role,
    note: entry.note || "",
    at: entry.at,
  }
}

async function createBooking(req, res) {
  try {
    const body = req.body || {}
    const serviceId = body.serviceId || body.service
    const area = typeof body.area === "string" ? body.area.trim() : ""
    const address = typeof body.address === "string" ? body.address.trim() : ""
    const notes = typeof body.notes === "string" ? body.notes.trim() : ""
    const scheduledDate = new Date(body.scheduledAt)

    if (!serviceId || !mongoose.Types.ObjectId.isValid(String(serviceId))) {
      return res.status(400).json({ message: "A valid serviceId is required." })
    }
    if (!area || !address) {
      return res.status(400).json({ message: "Area and address are required." })
    }
    if (!body.scheduledAt || Number.isNaN(scheduledDate.getTime())) {
      return res.status(400).json({ message: "A valid scheduledAt date/time is required." })
    }
    if (scheduledDate.getTime() < Date.now()) {
      return res.status(400).json({ message: "Please choose a future date and time." })
    }

    const service = await Service.findById(serviceId)
    if (!service || !service.active) {
      return res.status(404).json({ message: "Active service not found." })
    }

    const trackingNumber = await generateTrackingNumber()
    const booking = await Booking.create({
      trackingNumber,
      customer: req.user.id,
      provider: null,
      service: service._id,
      category: service.category,
      area,
      address,
      scheduledAt: scheduledDate,
      notes,
      status: "Requested",
      price: service.basePrice,
      paymentStatus: "unpaid",
    })

    await BookingStatusHistory.create({
      booking: booking._id,
      status: "Requested",
      changedBy: req.user.id,
      role: normalizeRole(req.user.role),
      note: notes || "Booking requested",
      at: new Date(),
    })

    const populated = await Booking.findById(booking._id)
      .populate("service", "name category basePrice")
      .populate("customer", "username email phone avatar location")
      .populate("provider", "username email phone avatar location")

    const bookingPayload = toBookingResponse(populated || booking)
    try {
      await notifyBookingCreated({ booking: bookingPayload, serviceName: service.name })
    } catch (notifyError) {
      console.error("Failed to send booking creation notification:", notifyError?.message || notifyError)
    }

    return res.status(201).json({
      message: "Booking created.",
      booking: bookingPayload,
    })
  } catch (error) {
    console.error("Failed to create booking:", error?.message || error)
    return res.status(500).json({ message: "Unable to create booking." })
  }
}

async function listBookings(req, res) {
  try {
    const { status, category, area, q, page: rawPage, limit: rawLimit } = req.query
    const page = parsePositiveInteger(rawPage, 1)
    const requestedLimit = parsePositiveInteger(rawLimit, 20)
    if (page === null || requestedLimit === null) {
      return res.status(400).json({ message: "Page and limit must be positive integers." })
    }
    const limit = Math.min(requestedLimit, 50)

    if (status && (typeof status !== "string" || !BOOKING_STATUSES.includes(status))) {
      return res.status(400).json({ message: "Invalid booking status filter." })
    }
    if (category && (typeof category !== "string" || !SERVICE_CATEGORIES.includes(category))) {
      return res.status(400).json({ message: "Invalid category filter." })
    }

    const role = normalizeRole(req.user.role)
    const clauses = []

    if (role === "customer") {
      clauses.push({ customer: req.user.id })
    } else if (role === "provider") {
      const profile = await ProviderProfile.findOne({ user: req.user.id })
      if (profile && profile.status === "verified" && profile.categories.length && profile.areas.length) {
        const areaMatchers = profile.areas.map((item) => new RegExp(`^${escapeRegex(item.trim())}$`, "i"))
        clauses.push({
          $or: [
            { provider: req.user.id },
            {
              status: "Requested",
              provider: null,
              category: { $in: profile.categories },
              area: { $in: areaMatchers },
            },
          ],
        })
      } else {
        clauses.push({ provider: req.user.id })
      }
    } else if (role !== "admin") {
      return res.status(403).json({ message: "Forbidden" })
    }

    if (status) clauses.push({ status })
    if (category) clauses.push({ category })
    if (typeof area === "string" && area.trim()) {
      clauses.push({ area: new RegExp(escapeRegex(area.trim()), "i") })
    }
    if (typeof q === "string" && q.trim()) {
      clauses.push({ trackingNumber: new RegExp(escapeRegex(q.trim()), "i") })
    }

    const filter = clauses.length > 1 ? { $and: clauses } : clauses[0] || {}

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate("service", "name category basePrice")
        .populate("customer", "username email phone avatar location")
        .populate("provider", "username email phone avatar location")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Booking.countDocuments(filter),
    ])

    return res.status(200).json({
      bookings: bookings.map(toBookingResponse),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch (error) {
    console.error("Failed to list bookings:", error?.message || error)
    return res.status(500).json({ message: "Unable to fetch bookings." })
  }
}

async function getBookingById(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID." })
  }

  try {
    const booking = await Booking.findById(id)
      .populate("service", "name category basePrice")
      .populate("customer", "username email phone avatar location")
      .populate("provider", "username email phone avatar location")

    if (!booking) {
      return res.status(404).json({ message: "Booking not found." })
    }
    if (!canAccessBooking(req.user, booking)) {
      return res.status(403).json({ message: "Forbidden" })
    }

    return res.status(200).json({ booking: toBookingResponse(booking) })
  } catch {
    return res.status(500).json({ message: "Unable to fetch booking." })
  }
}

async function getBookingHistory(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID." })
  }

  try {
    const booking = await Booking.findById(id)
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." })
    }
    if (!canAccessBooking(req.user, booking)) {
      return res.status(403).json({ message: "Forbidden" })
    }

    const history = await BookingStatusHistory.find({ booking: booking._id })
      .sort({ at: 1, _id: 1 })
      .populate("changedBy", "username email role")

    return res.status(200).json({ history: history.map(toHistoryResponse) })
  } catch {
    return res.status(500).json({ message: "Unable to fetch booking history." })
  }
}

async function updateBookingStatus(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID." })
  }

  const { status: nextStatus, note } = req.body || {}
  if (typeof nextStatus !== "string" || !BOOKING_STATUSES.includes(nextStatus)) {
    return res.status(400).json({ message: "A valid booking status is required." })
  }
  if (note !== undefined && typeof note !== "string") {
    return res.status(400).json({ message: "Note must be a string." })
  }

  try {
    const role = normalizeRole(req.user.role)
    const txResult = await runInTransaction(async (session) => {
      const booking = await Booking.findById(id, null, { session })
      if (!booking) {
        throw new HttpError(404, "Booking not found.")
      }

      const providerProfile = role === "provider"
        ? await ProviderProfile.findOne({ user: req.user.id }, null, { session })
        : null

      const decision = evaluateBookingTransition({
        booking,
        nextStatus,
        actor: req.user,
        providerProfile,
      })

      if (!decision.allowed) {
        throw new HttpError(decision.status, decision.message)
      }

      const condition = { _id: booking._id, status: booking.status }
      const updateSet = { status: nextStatus }
      if (decision.assignProvider) {
        condition.provider = null
        updateSet.provider = req.user.id
      }

      const updatedBooking = await Booking.findOneAndUpdate(
        condition,
        { $set: updateSet },
        { returnDocument: "after", runValidators: true, session }
      )

      if (!updatedBooking) {
        throw new HttpError(409, "Booking status has already changed.")
      }

      const [historyEntry] = await BookingStatusHistory.create([{
        booking: updatedBooking._id,
        status: nextStatus,
        changedBy: req.user.id,
        role,
        note: typeof note === "string" ? note.trim() : "",
        at: new Date(),
      }], { session })

      const populatedBooking = await Booking.findById(updatedBooking._id, null, { session })
        .populate("service", "name category basePrice")
        .populate("customer", "username email phone avatar location")
        .populate("provider", "username email phone avatar location")

      return {
        previousStatus: booking.status,
        bookingPayload: toBookingResponse(populatedBooking || updatedBooking),
        historyEntry: toHistoryResponse(historyEntry),
      }
    })

    try {
      await notifyBookingStatusChanged({
        booking: txResult.bookingPayload,
        previousStatus: txResult.previousStatus,
        nextStatus,
        actorRole: role,
      })
    } catch (notifyError) {
      console.error("Failed to send status change notification:", notifyError?.message || notifyError)
    }

    return res.status(200).json({
      message: `Booking status updated to ${nextStatus}.`,
      booking: txResult.bookingPayload,
      historyEntry: txResult.historyEntry,
    })
  } catch (error) {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ message: error.message })
    }
    console.error("Failed to update booking status:", error?.message || error)
    return res.status(500).json({
      message: isTransactionUnsupportedError(error)
        ? error.message
        : "Unable to update booking status.",
    })
  }
}

function toMessageResponse(message, sender = null) {
  const senderSummary = sender && typeof sender === "object"
    ? toUserSummary(sender._id ? sender : {
        _id: sender.id,
        username: sender.name || sender.username,
        email: sender.email,
        phone: sender.phone,
        avatar: sender.avatar,
        location: sender.location,
      })
    : extractId(message.sender)

  return {
    id: extractId(message._id),
    booking: extractId(message.booking),
    sender: senderSummary,
    text: message.text,
    createdAt: message.createdAt ?? null,
    updatedAt: message.updatedAt ?? null,
  }
}

async function getBookingMessages(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID." })
  }

  try {
    const booking = await Booking.findById(id)
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." })
    }

    const role = normalizeRole(req.user.role)
    const customerId = extractId(booking.customer)
    const providerId = extractId(booking.provider)
    const userId = extractId(req.user.id || req.user._id)
    const isParticipant = (role === "customer" && customerId === userId)
      || (role === "provider" && providerId && providerId === userId)
    if (!isParticipant) {
      return res.status(403).json({ message: "Forbidden" })
    }

    const messages = await BookingMessage.find({ booking: booking._id })
      .sort({ createdAt: 1, _id: 1 })
      .populate("sender", "username email phone avatar location")

    return res.status(200).json({
      messages: messages.map((message) => toMessageResponse(message, message.sender)),
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch booking messages." })
  }
}

async function createBookingMessage(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID." })
  }

  const text = typeof req.body?.text === "string" ? req.body.text.trim() : ""
  if (!text) {
    return res.status(400).json({ message: "Message text is required." })
  }
  if (text.length > 1000) {
    return res.status(400).json({ message: "Message text must be 1000 characters or fewer." })
  }

  try {
    const booking = await Booking.findById(id)
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." })
    }

    const role = normalizeRole(req.user.role)
    const customerId = extractId(booking.customer)
    const providerId = extractId(booking.provider)
    const userId = extractId(req.user.id || req.user._id)
    const isParticipant = (role === "customer" && customerId === userId)
      || (role === "provider" && providerId && providerId === userId)
    if (!isParticipant) {
      return res.status(403).json({ message: "Forbidden" })
    }

    if (!providerId) {
      return res.status(400).json({ message: "A provider must be assigned before messages can be sent." })
    }
    if (booking.status === "Completed" || booking.status === "Cancelled") {
      return res.status(400).json({ message: "Messages are closed for completed or cancelled bookings." })
    }

    const message = await BookingMessage.create({
      booking: booking._id,
      sender: req.user.id,
      text,
    })

    const messagePayload = toMessageResponse(message, req.user)
    safeEmitToUser(customerId, "message:new", {
      bookingId: id,
      message: messagePayload,
    })
    safeEmitToUser(providerId, "message:new", {
      bookingId: id,
      message: messagePayload,
    })

    const recipientId = role === "customer" ? providerId : customerId
    try {
      await createAndEmitNotification({
        userId: recipientId,
        type: "booking:message",
        title: "New booking message",
        message: text,
        bookingId: id,
      })
    } catch (notifyError) {
      console.error("Failed to send booking message notification:", notifyError?.message || notifyError)
    }

    return res.status(201).json({
      message: "Message sent.",
      chatMessage: messagePayload,
    })
  } catch {
    return res.status(500).json({ message: "Unable to send booking message." })
  }
}

export {
  createBooking,
  createBookingMessage,
  getBookingById,
  getBookingHistory,
  getBookingMessages,
  listBookings,
  updateBookingStatus,
}
