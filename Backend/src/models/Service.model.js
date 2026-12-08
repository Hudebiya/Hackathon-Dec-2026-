import mongoose from "mongoose"

export const SERVICE_CATEGORIES = Object.freeze(["home", "health"])

const serviceSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  category: {
    type: String,
    required: true,
    enum: SERVICE_CATEGORIES,
  },
  description: {
    type: String,
    default: "",
    trim: true,
  },
  basePrice: {
    type: Number,
    required: true,
    min: 0,
  },
  active: {
    type: Boolean,
    default: true,
  },
}, { timestamps: true })

serviceSchema.index({ category: 1, active: 1 })

const Service = mongoose.model("service", serviceSchema)
export default Service
