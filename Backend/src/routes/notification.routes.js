import express from "express"
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../controllers/notification.controller.js"
import { authenticateToken } from "../middlewares/auth.middleware.js"

const router = express.Router()

router.use(authenticateToken)
router.get("/", listNotifications)
router.get("/unread-count", getUnreadNotificationCount)
router.patch("/read-all", markAllNotificationsRead)
router.patch("/:id/read", markNotificationRead)

export default router
