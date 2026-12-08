import mongoose from "mongoose"

const counterSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
  },
  seq: {
    type: Number,
    default: 0,
  },
}, { timestamps: true })

const Counter = mongoose.model("counter", counterSchema)

/**
 * Format a numeric sequence into a Sahulat booking tracking number (SH-YYYY-0001).
 */
export function formatTrackingNumber(seq, year = new Date().getUTCFullYear()) {
  const padded = String(seq).padStart(4, "0")
  return `SH-${year}-${padded}`
}

/**
 * Atomically increment the yearly booking counter and return the next tracking number.
 */
export async function generateTrackingNumber(year = new Date().getUTCFullYear()) {
  const key = `booking:${year}`
  const counter = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { returnDocument: "after", upsert: true }
  )
  return formatTrackingNumber(counter.seq, year)
}

export default Counter
