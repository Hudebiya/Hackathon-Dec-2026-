import express from "express"
import {
  applyProvider,
  getMyProviderProfile,
  getVerifiedProviders,
} from "../controllers/provider.controller.js"
import { authenticateToken } from "../middlewares/auth.middleware.js"
import { uploadProviderDocuments } from "../middlewares/provider-upload.middleware.js"
import { requireRole } from "../middlewares/rbac.middleware.js"

const router = express.Router()

router.get("/verified", getVerifiedProviders)
router.get("/me", authenticateToken, requireRole("provider"), getMyProviderProfile)
router.post("/apply", authenticateToken, requireRole("provider"), uploadProviderDocuments, applyProvider)

export default router
