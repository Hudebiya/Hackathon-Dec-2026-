import mongoose from "mongoose"
import Counter from "./Counter.model.js"

export const PAYMENT_RECORD_STATUSES = Object.freeze(["success", "failed"])

const paymentSchema = new mongoose.Schema({
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "booking",
    required: true,
    index: true,
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  status: {
    type: String,
    required: true,
    enum: PAYMENT_RECORD_STATUSES,
  },
  idempotencyKey: {
    type: String,
    required: true,
    trim: true,
  },
  receiptNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
}, { timestamps: true })

paymentSchema.index({ customer: 1, idempotencyKey: 1 }, { unique: true })
paymentSchema.index({ customer: 1, createdAt: -1 })

export function formatReceiptNumber(seq, year = new Date().getUTCFullYear()) {
  const padded = String(seq).padStart(4, "0")
  return `RCP-${year}-${padded}`
}

export async function generateReceiptNumber(year = new Date().getUTCFullYear(), options = {}) {
  const key = `payment:${year}`
  const updateOptions = { returnDocument: "after", upsert: true }
  if (options.session) updateOptions.session = options.session
  const counter = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    updateOptions
  )
  return formatReceiptNumber(counter.seq, year)
}

const Payment = mongoose.model("payment", paymentSchema)
export default Payment
