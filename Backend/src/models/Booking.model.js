import mongoose from "mongoose"
import { SERVICE_CATEGORIES } from "./Service.model.js"

export const BOOKING_STATUSES = Object.freeze([
  "Requested",
  "Accepted",
  "On the way",
  "In Progress",
  "Completed",
  "Cancelled",
])

export const PAYMENT_STATUSES = Object.freeze(["unpaid", "paid"])

const bookingSchema = new mongoose.Schema({
  trackingNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
    index: true,
  },
  provider: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    default: null,
    index: true,
  },
  service: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "service",
    required: true,
  },
  category: {
    type: String,
    required: true,
    enum: SERVICE_CATEGORIES,
    index: true,
  },
  area: {
    type: String,
    required: true,
    trim: true,
    index: true,
  },
  address: {
    type: String,
    required: true,
    trim: true,
  },
  scheduledAt: {
    type: Date,
    required: true,
  },
  notes: {
    type: String,
    default: "",
    trim: true,
    maxlength: 1000,
  },
  status: {
    type: String,
    required: true,
    enum: BOOKING_STATUSES,
    default: "Requested",
    index: true,
  },
  price: {
    type: Number,
    required: true,
    min: 0,
  },
  paymentStatus: {
    type: String,
    enum: PAYMENT_STATUSES,
    default: "unpaid",
  },
}, { timestamps: true })

bookingSchema.index({ status: 1, category: 1, area: 1 })
bookingSchema.index({ createdAt: -1 })

const Booking = mongoose.model("booking", bookingSchema)
export default Booking
