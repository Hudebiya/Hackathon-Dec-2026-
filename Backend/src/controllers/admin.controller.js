import bcrypt from "bcryptjs"
import userModel, { ROLES, VALID_ROLES } from "../models/users.model.js"
import Booking, { BOOKING_STATUSES } from "../models/Booking.model.js"
import Payment from "../models/Payment.model.js"
import ProviderProfile, { PROVIDER_STATUSES } from "../models/ProviderProfile.model.js"
import { SERVICE_CATEGORIES } from "../models/Service.model.js"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isValidRole(role) {
  return typeof role === "string" && VALID_ROLES.includes(role)
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

function isValidObjectId(id) {
  return typeof id === "string" && /^[a-f\d]{24}$/i.test(id)
}

function toAdminUser(user) {
  return {
    id: user._id.toString(),
    name: user.username,
    username: user.username,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt ?? null,
  }
}

function isDuplicateKeyError(error) {
  return error?.code === 11000
}

async function getAdminStats(_req, res) {
  try {
    const now = new Date()
    const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    const [
      totalUsers,
      roleCounts,
      newUsersLast7Days,
      totalBookings,
      bookingStatusCounts,
      bookingCategoryCounts,
      bookingAreaCounts,
      paymentTotals,
      providerStatusCounts,
    ] = await Promise.all([
      userModel.countDocuments(),
      userModel.aggregate([
        { $group: { _id: "$role", count: { $sum: 1 } } },
      ]),
      userModel.countDocuments({ createdAt: { $gte: lastWeek, $lte: now } }),
      Booking.countDocuments(),
      Booking.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Booking.aggregate([
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ]),
      Booking.aggregate([
        { $group: { _id: "$area", count: { $sum: 1 } } },
      ]),
      Payment.aggregate([
        { $match: { status: "success" } },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            last7Days: {
              $sum: {
                $cond: [
                  { $and: [{ $gte: ["$createdAt", lastWeek] }, { $lte: ["$createdAt", now] }] },
                  "$amount",
                  0,
                ],
              },
            },
          },
        },
      ]),
      ProviderProfile.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ])
    const usersByRole = Object.fromEntries(ROLES.map((role) => [role, 0]))
    const bookingsByStatus = Object.fromEntries(BOOKING_STATUSES.map((status) => [status, 0]))
    const bookingsByCategory = Object.fromEntries(SERVICE_CATEGORIES.map((category) => [category, 0]))
    const bookingsByArea = {}
    const providersByStatus = Object.fromEntries(PROVIDER_STATUSES.map((status) => [status, 0]))

    for (const { _id, count } of roleCounts) {
      usersByRole[_id] = count
    }
    for (const { _id, count } of bookingStatusCounts) {
      bookingsByStatus[_id] = count
    }
    for (const { _id, count } of bookingCategoryCounts) {
      bookingsByCategory[_id] = count
    }
    for (const { _id, count } of bookingAreaCounts) {
      bookingsByArea[_id] = count
    }
    for (const { _id, count } of providerStatusCounts) {
      providersByStatus[_id] = count
    }

    return res.status(200).json({
      totalUsers,
      usersByRole,
      newUsersLast7Days,
      totalBookings,
      bookingsByStatus,
      bookingsByCategory,
      bookingsByArea,
      revenue: {
        total: paymentTotals[0]?.total ?? 0,
        last7Days: paymentTotals[0]?.last7Days ?? 0,
        currency: "PKR",
        simulated: true,
      },
      providersByStatus,
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch user statistics." })
  }
}

async function getAdminBookings(req, res) {
  const {
    page: rawPage,
    limit: rawLimit,
    q,
    status: rawStatus,
    category: rawCategory,
    area,
    from: rawFrom,
    to: rawTo,
  } = req.query

  const status = typeof rawStatus === "string" && rawStatus.trim() === "" ? undefined : rawStatus
  const category = typeof rawCategory === "string" && rawCategory.trim() === "" ? undefined : rawCategory
  const from = typeof rawFrom === "string" && rawFrom.trim() === "" ? undefined : rawFrom
  const to = typeof rawTo === "string" && rawTo.trim() === "" ? undefined : rawTo

  const page = parsePositiveInteger(rawPage, 1)
  const requestedLimit = parsePositiveInteger(rawLimit, 20)
  if (page === null || requestedLimit === null) {
    return res.status(400).json({ message: "Page and limit must be positive integers." })
  }
  if (
    (q !== undefined && typeof q !== "string") ||
    (status !== undefined && (typeof status !== "string" || !BOOKING_STATUSES.includes(status))) ||
    (category !== undefined && (typeof category !== "string" || !SERVICE_CATEGORIES.includes(category))) ||
    (area !== undefined && typeof area !== "string") ||
    (from !== undefined && typeof from !== "string") ||
    (to !== undefined && typeof to !== "string")
  ) {
    return res.status(400).json({ message: "Invalid booking search parameters." })
  }

  const trimmedFrom = from === undefined ? null : from.trim()
  const trimmedTo = to === undefined ? null : to.trim()
  const fromDate = trimmedFrom === null ? null : new Date(trimmedFrom)
  const toDate = trimmedTo === null
    ? null
    : new Date(/^\d{4}-\d{2}-\d{2}$/.test(trimmedTo) ? `${trimmedTo}T23:59:59.999Z` : trimmedTo)
  if (
    (fromDate && Number.isNaN(fromDate.getTime())) ||
    (toDate && Number.isNaN(toDate.getTime())) ||
    (fromDate && toDate && fromDate > toDate)
  ) {
    return res.status(400).json({ message: "Invalid booking date range." })
  }

  const filter = {}
  if (q?.trim()) filter.trackingNumber = new RegExp(escapeRegex(q.trim()), "i")
  if (status) filter.status = status
  if (category) filter.category = category
  if (area?.trim()) filter.area = new RegExp(escapeRegex(area.trim()), "i")
  if (fromDate || toDate) {
    filter.createdAt = {}
    if (fromDate) filter.createdAt.$gte = fromDate
    if (toDate) filter.createdAt.$lte = toDate
  }

  const limit = Math.min(requestedLimit, 50)
  try {
    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .populate("service", "name")
        .populate("customer", "username email")
        .populate("provider", "username")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Booking.countDocuments(filter),
    ])

    return res.status(200).json({
      bookings: bookings.map((booking) => ({
        trackingNumber: booking.trackingNumber,
        service: booking.service?.name ?? null,
        category: booking.category,
        area: booking.area,
        status: booking.status,
        price: booking.price,
        paymentStatus: booking.paymentStatus,
        customer: {
          name: booking.customer?.username ?? null,
          email: booking.customer?.email ?? null,
        },
        provider: booking.provider?.username ?? null,
        scheduledAt: booking.scheduledAt ?? null,
        createdAt: booking.createdAt ?? null,
      })),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch bookings." })
  }
}

async function getAdminUsers(req, res) {
  const { search: rawSearch = "", role: rawRole, page: rawPage, limit: rawLimit } = req.query
  if (typeof rawSearch !== "string" || (rawRole !== undefined && typeof rawRole !== "string")) {
    return res.status(400).json({ message: "Invalid user search parameters." })
  }

  const page = parsePositiveInteger(rawPage, 1)
  const requestedLimit = parsePositiveInteger(rawLimit, 10)
  if (page === null || requestedLimit === null) {
    return res.status(400).json({ message: "Page and limit must be positive integers." })
  }
  if (rawRole && !isValidRole(rawRole)) {
    return res.status(400).json({ message: "Invalid user role." })
  }

  const limit = Math.min(requestedLimit, 50)
  const filter = {}
  const search = rawSearch.trim()

  if (search) {
    const searchPattern = new RegExp(escapeRegex(search), "i")
    filter.$or = [{ username: searchPattern }, { email: searchPattern }]
  }
  if (rawRole) filter.role = rawRole

  try {
    const [users, total] = await Promise.all([
      userModel.find(filter)
        .select("-password -__v")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      userModel.countDocuments(filter),
    ])

    return res.status(200).json({
      users: users.map(toAdminUser),
      total,
      page,
      pages: Math.ceil(total / limit),
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch users." })
  }
}

async function createAdminUser(req, res) {
  const body = req.body
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ message: "A valid user body is required." })
  }

  const { name, email: rawEmail, password, role } = body
  if (
    typeof name !== "string" || !name.trim() ||
    typeof rawEmail !== "string" || !EMAIL_PATTERN.test(rawEmail.trim()) ||
    typeof password !== "string" || password.length < 8 ||
    !isValidRole(role)
  ) {
    return res.status(400).json({ message: "Name, valid email, password (at least 8 characters), and valid role are required." })
  }

  const username = name.trim()
  const email = rawEmail.trim().toLowerCase()
  const escapedEmail = escapeRegex(email)

  try {
    const existing = await userModel.findOne({
      $or: [
        { email: { $regex: `^${escapedEmail}$`, $options: "i" } },
        { username },
      ],
    })
    if (existing) {
      return res.status(409).json({ message: "A user with that email or name already exists." })
    }

    const hashedPassword = await bcrypt.hash(password, 10)
    const user = await userModel.create({ username, email, password: hashedPassword, role })
    return res.status(201).json({ user: toAdminUser(user) })
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({ message: "A user with that email or name already exists." })
    }
    return res.status(500).json({ message: "Unable to create user." })
  }
}

async function updateAdminUserRole(req, res) {
  const { id } = req.params
  const { role } = req.body || {}
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid user ID." })
  }
  if (!isValidRole(role)) {
    return res.status(400).json({ message: "Invalid user role." })
  }
  if (String(req.user.id) === id) {
    return res.status(403).json({ message: "You cannot change your own role." })
  }

  try {
    const user = await userModel.findById(id)
    if (!user) return res.status(404).json({ message: "User not found." })

    if (user.role === "admin" && role !== "admin") {
      const adminCount = await userModel.countDocuments({ role: "admin" })
      if (adminCount <= 1) {
        return res.status(409).json({ message: "The last remaining admin cannot be demoted." })
      }
    }

    user.role = role
    await user.save()
    return res.status(200).json({ user: toAdminUser(user) })
  } catch {
    return res.status(500).json({ message: "Unable to update user role." })
  }
}

async function deleteAdminUser(req, res) {
  const { id } = req.params
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid user ID." })
  }
  if (String(req.user.id) === id) {
    return res.status(403).json({ message: "You cannot delete your own account." })
  }

  try {
    const user = await userModel.findById(id)
    if (!user) return res.status(404).json({ message: "User not found." })

    if (user.role === "admin") {
      const adminCount = await userModel.countDocuments({ role: "admin" })
      if (adminCount <= 1) {
        return res.status(409).json({ message: "The last remaining admin cannot be deleted." })
      }
    }

    await user.deleteOne()
    return res.status(200).json({ message: "User deleted." })
  } catch {
    return res.status(500).json({ message: "Unable to delete user." })
  }
}

export {
  createAdminUser,
  deleteAdminUser,
  getAdminBookings,
  getAdminStats,
  getAdminUsers,
  updateAdminUserRole,
}
