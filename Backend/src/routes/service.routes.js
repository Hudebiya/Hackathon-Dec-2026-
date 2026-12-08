import express from "express"
import {
  createService,
  getServices,
  updateService,
} from "../controllers/service.controller.js"
import { authenticateToken } from "../middlewares/auth.middleware.js"
import { requireRole } from "../middlewares/rbac.middleware.js"

const router = express.Router()

router.get("/", getServices)
router.post("/", authenticateToken, requireRole("admin"), createService)
router.patch("/:id", authenticateToken, requireRole("admin"), updateService)

export default router
