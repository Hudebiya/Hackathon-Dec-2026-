import express from "express"
import { getWallet, topupWallet } from "../controllers/wallet.controller.js"
import { authenticateToken } from "../middlewares/auth.middleware.js"

const router = express.Router()

router.use(authenticateToken)
router.get("/", getWallet)
router.post("/topup", topupWallet)

export default router
