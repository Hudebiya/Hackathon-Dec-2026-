import express from "express"
import {
  createAdminUser,
  deleteAdminUser,
  getAdminBookings,
  getAdminStats,
  getAdminUsers,
  updateAdminUserRole,
} from "../controllers/admin.controller.js"
import {
  getAdminProviders,
  rejectProvider,
  verifyProvider,
} from "../controllers/provider.controller.js"
import {
  createService,
  getAdminServices,
  updateService,
} from "../controllers/service.controller.js"
import { authenticateAdminToken, requireAdmin } from "../middlewares/auth.middleware.js"

const router = express.Router()

router.use(authenticateAdminToken, requireAdmin)
router.get("/stats", getAdminStats)
router.get("/bookings", getAdminBookings)
router.get("/users", getAdminUsers)
router.post("/users", createAdminUser)
router.patch("/users/:id/role", updateAdminUserRole)
router.delete("/users/:id", deleteAdminUser)
router.get("/providers", getAdminProviders)
router.patch("/providers/:id/verify", verifyProvider)
router.patch("/providers/:id/reject", rejectProvider)
router.get("/services", getAdminServices)
router.post("/services", createService)
router.patch("/services/:id", updateService)
router.use((_req, res) => {
  return res.status(404).json({ message: "Admin route not found." })
})

export default router
