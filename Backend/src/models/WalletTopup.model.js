import mongoose from "mongoose"

const walletTopupSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },
  idempotencyKey: {
    type: String,
    required: true,
    trim: true,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  walletBalance: {
    type: Number,
    required: true,
    min: 0,
  },
}, { timestamps: true })

walletTopupSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true })
walletTopupSchema.index({ user: 1, createdAt: -1 })

const WalletTopup = mongoose.model("wallet_topup", walletTopupSchema)
export default WalletTopup
