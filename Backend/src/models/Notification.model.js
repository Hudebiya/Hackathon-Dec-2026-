import mongoose from "mongoose"

const notificationSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
    index: true,
  },
  type: {
    type: String,
    required: true,
    trim: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  message: {
    type: String,
    required: true,
    trim: true,
  },
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "booking",
    default: null,
  },
  read: {
    type: Boolean,
    default: false,
    index: true,
  },
}, { timestamps: true })

notificationSchema.index({ user: 1, createdAt: -1 })
notificationSchema.index({ user: 1, read: 1 })

const Notification = mongoose.model("notification", notificationSchema)
export default Notification
