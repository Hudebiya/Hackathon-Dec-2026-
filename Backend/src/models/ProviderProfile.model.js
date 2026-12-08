import mongoose from "mongoose"
import { SERVICE_CATEGORIES } from "./Service.model.js"

export const PROVIDER_STATUSES = Object.freeze(["pending", "verified", "rejected"])

const providerDocumentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  url: {
    type: String,
    required: true,
    trim: true,
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
  },
}, { _id: false })

const providerProfileSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
    unique: true,
  },
  categories: {
    type: [{
      type: String,
      enum: SERVICE_CATEGORIES,
    }],
    default: [],
  },
  areas: {
    type: [{
      type: String,
      trim: true,
    }],
    default: [],
  },
  bio: {
    type: String,
    default: "",
    trim: true,
    maxlength: 500,
  },
  documents: {
    type: [providerDocumentSchema],
    default: [],
  },
  status: {
    type: String,
    enum: PROVIDER_STATUSES,
    default: "pending",
  },
  rejectReason: {
    type: String,
    default: "",
    trim: true,
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    default: null,
  },
  reviewedAt: {
    type: Date,
    default: null,
  },
}, { timestamps: true })

providerProfileSchema.index({ status: 1, categories: 1 })

const ProviderProfile = mongoose.model("provider_profile", providerProfileSchema)
export default ProviderProfile
