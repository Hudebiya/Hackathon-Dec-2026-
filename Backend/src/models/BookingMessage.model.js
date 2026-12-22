import mongoose from "mongoose"

const bookingMessageSchema = new mongoose.Schema({
  booking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "booking",
    required: true,
    index: true,
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },
  text: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000,
  },
}, { timestamps: true })

bookingMessageSchema.index({ booking: 1, createdAt: 1 })

const BookingMessage = mongoose.model("bookingMessage", bookingMessageSchema)
export default BookingMessage
