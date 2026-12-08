import mongoose from "mongoose"
import ProviderProfile, { PROVIDER_STATUSES } from "../models/ProviderProfile.model.js"
import { SERVICE_CATEGORIES } from "../models/Service.model.js"
import uploadFile from "../../services/storage.service.js"
import { extractId } from "../middlewares/rbac.middleware.js"
import { createAndEmitNotification } from "../services/notification.service.js"

const MIME_TO_EXT = Object.freeze({
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
})

function parseStringList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean)
  }
  if (typeof value !== "string") return []
  const trimmed = value.trim()
  if (!trimmed) return []
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item || "").trim()).filter(Boolean)
      }
    } catch {
      return []
    }
  }
  return trimmed.split(",").map((item) => item.trim()).filter(Boolean)
}

function toProviderResponse(profile, { publicOnly = false } = {}) {
  const userObj = profile.user && typeof profile.user === "object" && profile.user._id
    ? {
        id: profile.user._id.toString(),
        name: profile.user.username,
        username: profile.user.username,
        avatar: profile.user.avatar || "",
        location: profile.user.location || "",
        ...(publicOnly ? {} : { email: profile.user.email, phone: profile.user.phone || "" }),
      }
    : profile.user?.toString?.() || profile.user

  const base = {
    id: profile._id.toString(),
    user: userObj,
    categories: profile.categories || [],
    areas: profile.areas || [],
    bio: profile.bio || "",
    status: profile.status,
    verified: profile.status === "verified",
    createdAt: profile.createdAt ?? null,
    updatedAt: profile.updatedAt ?? null,
  }

  if (publicOnly) return base

  return {
    ...base,
    documents: profile.documents || [],
    rejectReason: profile.rejectReason || "",
    reviewedBy: profile.reviewedBy?.username
      ? {
          id: profile.reviewedBy._id.toString(),
          name: profile.reviewedBy.username,
          email: profile.reviewedBy.email,
        }
      : profile.reviewedBy?.toString?.() || null,
    reviewedAt: profile.reviewedAt ?? null,
  }
}

async function applyProvider(req, res) {
  try {
    const rawCategories = parseStringList(req.body?.categories)
    const categories = [...new Set(rawCategories.map((item) => item.toLowerCase()))]
    const areas = [...new Set(parseStringList(req.body?.areas))]
    const bio = typeof req.body?.bio === "string" ? req.body.bio.trim() : ""

    if (!categories.length || categories.some((category) => !SERVICE_CATEGORIES.includes(category))) {
      return res.status(400).json({ message: "At least one valid category (home or health) is required." })
    }
    if (!areas.length) {
      return res.status(400).json({ message: "At least one service area is required." })
    }
    if (bio.length > 500) {
      return res.status(400).json({ message: "Bio must be 500 characters or fewer." })
    }

    const uploadedDocuments = []
    if (Array.isArray(req.files) && req.files.length > 0) {
      for (let index = 0; index < req.files.length; index += 1) {
        const file = req.files[index]
        const ext = MIME_TO_EXT[file.mimetype] || "bin"
        const uploaded = await uploadFile(file.buffer, file.originalname, {
          folder: "provider-documents",
          fileName: `provider-${req.user.id}-${Date.now()}-${index + 1}.${ext}`,
        })
        if (!uploaded?.url) {
          throw new Error("ImageKit did not return a document URL.")
        }
        uploadedDocuments.push({
          name: file.originalname || `document-${index + 1}.${ext}`,
          url: uploaded.url,
          uploadedAt: new Date(),
        })
      }
    }

    const existing = await ProviderProfile.findOne({ user: req.user.id })
    if (existing) {
      existing.categories = categories
      existing.areas = areas
      existing.bio = bio
      if (uploadedDocuments.length > 0) {
        existing.documents = uploadedDocuments
      }
      existing.status = "pending"
      existing.rejectReason = ""
      existing.reviewedBy = null
      existing.reviewedAt = null
      await existing.save()
      await existing.populate("user", "username email avatar phone location")
      return res.status(200).json({
        message: "Provider application updated and submitted for review.",
        provider: toProviderResponse(existing),
      })
    }

    const created = await ProviderProfile.create({
      user: req.user.id,
      categories,
      areas,
      bio,
      documents: uploadedDocuments,
      status: "pending",
    })
    await created.populate("user", "username email avatar phone location")
    return res.status(201).json({
      message: "Provider application submitted for review.",
      provider: toProviderResponse(created),
    })
  } catch (error) {
    console.error("Failed to submit provider application:", error?.message || error)
    return res.status(500).json({ message: "Unable to submit provider application." })
  }
}

async function getMyProviderProfile(req, res) {
  try {
    const profile = await ProviderProfile.findOne({ user: req.user.id })
      .populate("user", "username email avatar phone location")
      .populate("reviewedBy", "username email")

    if (!profile) {
      return res.status(200).json({ provider: null })
    }

    return res.status(200).json({ provider: toProviderResponse(profile) })
  } catch {
    return res.status(500).json({ message: "Unable to fetch provider profile." })
  }
}

async function getVerifiedProviders(req, res) {
  try {
    const filter = { status: "verified" }
    const { category, area } = req.query

    if (category) {
      if (!SERVICE_CATEGORIES.includes(String(category))) {
        return res.status(400).json({ message: "Invalid service category." })
      }
      filter.categories = String(category)
    }
    if (typeof area === "string" && area.trim()) {
      const escaped = area.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      filter.areas = new RegExp(`^${escaped}$`, "i")
    }

    const providers = await ProviderProfile.find(filter)
      .populate("user", "username avatar location")
      .sort({ createdAt: -1 })

    return res.status(200).json({
      providers: providers.map((profile) => toProviderResponse(profile, { publicOnly: true })),
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch verified providers." })
  }
}

async function getAdminProviders(req, res) {
  try {
    const { status } = req.query
    const filter = {}
    if (status !== undefined && status !== "") {
      if (typeof status !== "string" || !PROVIDER_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Invalid provider status filter." })
      }
      filter.status = status
    }

    const providers = await ProviderProfile.find(filter)
      .populate("user", "username email avatar phone location")
      .populate("reviewedBy", "username email")
      .sort({ createdAt: -1, _id: -1 })

    return res.status(200).json({
      providers: providers.map((profile) => toProviderResponse(profile)),
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch provider applications." })
  }
}

async function verifyProvider(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid provider ID." })
  }

  try {
    const profile = await ProviderProfile.findById(id)
    if (!profile) {
      return res.status(404).json({ message: "Provider application not found." })
    }

    profile.status = "verified"
    profile.rejectReason = ""
    profile.reviewedBy = req.user.id
    profile.reviewedAt = new Date()
    await profile.save()
    await profile.populate("user", "username email avatar phone location")
    await profile.populate("reviewedBy", "username email")

    const providerUserId = extractId(profile.user)
    if (providerUserId) {
      try {
        await createAndEmitNotification({
          userId: providerUserId,
          type: "provider:verified",
          title: "Provider profile verified",
          message: "Your provider profile has been verified.",
        })
      } catch (notifyError) {
        console.error("Failed to send provider verification notification:", notifyError?.message || notifyError)
      }
    }

    return res.status(200).json({
      message: "Provider verified.",
      provider: toProviderResponse(profile),
    })
  } catch {
    return res.status(500).json({ message: "Unable to verify provider." })
  }
}

async function rejectProvider(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid provider ID." })
  }

  const rawReason = req.body?.reason ?? req.body?.rejectReason
  const reason = typeof rawReason === "string" ? rawReason.trim() : ""
  if (!reason) {
    return res.status(400).json({ message: "A rejection reason is required." })
  }

  try {
    const profile = await ProviderProfile.findById(id)
    if (!profile) {
      return res.status(404).json({ message: "Provider application not found." })
    }

    profile.status = "rejected"
    profile.rejectReason = reason
    profile.reviewedBy = req.user.id
    profile.reviewedAt = new Date()
    await profile.save()
    await profile.populate("user", "username email avatar phone location")
    await profile.populate("reviewedBy", "username email")

    const providerUserId = extractId(profile.user)
    if (providerUserId) {
      try {
        await createAndEmitNotification({
          userId: providerUserId,
          type: "provider:rejected",
          title: "Provider profile rejected",
          message: profile.rejectReason
            ? `Your provider profile was rejected: ${profile.rejectReason}`
            : "Your provider profile was rejected.",
        })
      } catch (notifyError) {
        console.error("Failed to send provider rejection notification:", notifyError?.message || notifyError)
      }
    }

    return res.status(200).json({
      message: "Provider rejected.",
      provider: toProviderResponse(profile),
    })
  } catch {
    return res.status(500).json({ message: "Unable to reject provider." })
  }
}

export {
  applyProvider,
  getAdminProviders,
  getMyProviderProfile,
  getVerifiedProviders,
  rejectProvider,
  verifyProvider,
}
