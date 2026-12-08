import express from "express"
import {
    clearProfileAvatar,
    getProfile,
    setProfileAvatar,
    updateProfile,
    updateProfilePassword
} from "../controllers/profile.controller.js"
import { authenticateToken } from "../middlewares/auth.middleware.js"
import { uploadAvatar } from "../middlewares/profile-upload.middleware.js"

const router = express.Router()

router.use(authenticateToken)
router.get("/", getProfile)
router.patch("/", updateProfile)
router.post("/avatar", uploadAvatar, setProfileAvatar)
router.delete("/avatar", clearProfileAvatar)
router.patch("/password", updateProfilePassword)

export default router
