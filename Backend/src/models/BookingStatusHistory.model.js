import mongoose from "mongoose"
import { BOOKING_STATUSES } from "./Booking.model.js"

const IMMUTABLE_HISTORY_ERROR = "BookingStatusHistory is append-only and cannot be modified or deleted."

const bookingStatusHistorySchema = new mongoose.Schema({
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "booking",
    required: true,
    index: true,
    immutable: true,
  },
  status: {
    type: String,
    required: true,
    enum: BOOKING_STATUSES,
    immutable: true,
  },
  changedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
    immutable: true,
  },
  role: {
    type: String,
    required: true,
    trim: true,
    immutable: true,
  },
  note: {
    type: String,
    default: "",
    trim: true,
    immutable: true,
  },
  at: {
    type: Date,
    default: Date.now,
    immutable: true,
  },
})

function rejectHistoryMutation() {
  throw new Error(IMMUTABLE_HISTORY_ERROR)
}

bookingStatusHistorySchema.pre("save", function guardAppendOnlySave() {
  if (!this.isNew) {
    rejectHistoryMutation()
  }
})

for (const hook of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
]) {
  bookingStatusHistorySchema.pre(hook, rejectHistoryMutation)
}

bookingStatusHistorySchema.index({ booking: 1, at: 1 })

const BookingStatusHistory = mongoose.model("booking_status_history", bookingStatusHistorySchema)
export { IMMUTABLE_HISTORY_ERROR }
export default BookingStatusHistory
