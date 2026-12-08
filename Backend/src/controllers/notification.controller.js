import mongoose from "mongoose"
import Notification from "../models/Notification.model.js"
import { extractId } from "../middlewares/rbac.middleware.js"
import { toNotificationPayload } from "../services/notification.service.js"

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null
  const num = Number(value)
  return Number.isSafeInteger(num) && num > 0 ? num : null
}

async function listNotifications(req, res) {
  const page = parsePositiveInteger(req.query.page, 1)
  const requestedLimit = parsePositiveInteger(req.query.limit, 20)
  if (page === null || requestedLimit === null) {
    return res.status(400).json({ message: "Page and limit must be positive integers." })
  }
  const limit = Math.min(requestedLimit, 50)

  try {
    const filter = { user: req.user.id }
    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ user: req.user.id, read: false }),
    ])

    return res.status(200).json({
      notifications: notifications.map(toNotificationPayload),
      total,
      page,
      pages: Math.ceil(total / limit),
      unreadCount,
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch notifications." })
  }
}

async function getUnreadNotificationCount(req, res) {
  try {
    const unreadCount = await Notification.countDocuments({ user: req.user.id, read: false })
    return res.status(200).json({ unreadCount })
  } catch {
    return res.status(500).json({ message: "Unable to fetch unread notification count." })
  }
}

async function markNotificationRead(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid notification ID." })
  }

  try {
    const notification = await Notification.findById(id)
    if (!notification) {
      return res.status(404).json({ message: "Notification not found." })
    }
    if (extractId(notification.user) !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" })
    }

    if (!notification.read) {
      notification.read = true
      await notification.save()
    }

    return res.status(200).json({
      notification: toNotificationPayload(notification),
    })
  } catch {
    return res.status(500).json({ message: "Unable to update notification." })
  }
}

async function markAllNotificationsRead(req, res) {
  try {
    const result = await Notification.updateMany(
      { user: req.user.id, read: false },
      { $set: { read: true } }
    )
    return res.status(200).json({
      message: "All notifications marked as read.",
      modifiedCount: result.modifiedCount ?? 0,
    })
  } catch {
    return res.status(500).json({ message: "Unable to mark notifications as read." })
  }
}

export {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
}
