import express from "express"
import {
  createBooking,
  createBookingMessage,
  getBookingById,
  getBookingHistory,
  getBookingMessages,
  listBookings,
  updateBookingStatus,
} from "../controllers/booking.controller.js"
import { getBookingReceipt, payBooking } from "../controllers/wallet.controller.js"
import { authenticateToken } from "../middlewares/auth.middleware.js"
import { requireRole } from "../middlewares/rbac.middleware.js"

const router = express.Router()

router.use(authenticateToken)
router.post("/", requireRole("customer"), createBooking)
router.get("/", requireRole("customer", "provider", "admin"), listBookings)
router.get("/:id", requireRole("customer", "provider", "admin"), getBookingById)
router.patch("/:id/status", requireRole("customer", "provider", "admin"), updateBookingStatus)
router.get("/:id/history", requireRole("customer", "provider", "admin"), getBookingHistory)
router.get("/:id/messages", requireRole("customer", "provider"), getBookingMessages)
router.post("/:id/messages", requireRole("customer", "provider"), createBookingMessage)
router.post("/:id/pay", requireRole("customer"), payBooking)
router.get("/:id/receipt", requireRole("customer", "admin"), getBookingReceipt)

export default router
