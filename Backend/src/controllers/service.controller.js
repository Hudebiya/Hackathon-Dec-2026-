import mongoose from "mongoose"
import Service, { SERVICE_CATEGORIES } from "../models/Service.model.js"

function toServiceResponse(service) {
  return {
    id: service._id.toString(),
    name: service.name,
    category: service.category,
    description: service.description || "",
    basePrice: service.basePrice,
    active: Boolean(service.active),
    createdAt: service.createdAt ?? null,
    updatedAt: service.updatedAt ?? null,
  }
}

async function getServices(req, res) {
  try {
    const { category, q } = req.query
    const filter = { active: true }

    if (category) {
      if (typeof category !== "string" || !SERVICE_CATEGORIES.includes(category)) {
        return res.status(400).json({ message: "Invalid service category." })
      }
      filter.category = category
    }
    if (typeof q === "string" && q.trim()) {
      const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      const pattern = new RegExp(escaped, "i")
      filter.$or = [{ name: pattern }, { description: pattern }]
    }

    const services = await Service.find(filter).sort({ category: 1, name: 1 })
    return res.status(200).json({ services: services.map(toServiceResponse) })
  } catch {
    return res.status(500).json({ message: "Unable to fetch services." })
  }
}

async function getAdminServices(_req, res) {
  try {
    const services = await Service.find().sort({ category: 1, name: 1 })
    return res.status(200).json({ services: services.map(toServiceResponse) })
  } catch {
    return res.status(500).json({ message: "Unable to fetch services." })
  }
}

async function createService(req, res) {
  const { name, category, description, basePrice, active } = req.body || {}
  const numericPrice = Number(basePrice)

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Service name is required." })
  }
  if (typeof category !== "string" || !SERVICE_CATEGORIES.includes(category)) {
    return res.status(400).json({ message: "Category must be home or health." })
  }
  if (basePrice === undefined || basePrice === null || String(basePrice).trim() === "" ||
      !Number.isFinite(numericPrice) || numericPrice < 0) {
    return res.status(400).json({ message: "A non-negative basePrice is required." })
  }

  try {
    const service = await Service.create({
      name: name.trim(),
      category,
      description: typeof description === "string" ? description.trim() : "",
      basePrice: numericPrice,
      active: active === undefined ? true : Boolean(active),
    })
    return res.status(201).json({
      message: "Service created.",
      service: toServiceResponse(service),
    })
  } catch {
    return res.status(500).json({ message: "Unable to create service." })
  }
}

async function updateService(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid service ID." })
  }

  try {
    const service = await Service.findById(id)
    if (!service) {
      return res.status(404).json({ message: "Service not found." })
    }

    const { name, category, description, basePrice, active } = req.body || {}
    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ message: "Service name must be a non-empty string." })
      }
      service.name = name.trim()
    }
    if (category !== undefined) {
      if (typeof category !== "string" || !SERVICE_CATEGORIES.includes(category)) {
        return res.status(400).json({ message: "Category must be home or health." })
      }
      service.category = category
    }
    if (description !== undefined) {
      if (typeof description !== "string") {
        return res.status(400).json({ message: "Description must be a string." })
      }
      service.description = description.trim()
    }
    if (basePrice !== undefined) {
      const numericPrice = Number(basePrice)
      if (String(basePrice).trim() === "" || !Number.isFinite(numericPrice) || numericPrice < 0) {
        return res.status(400).json({ message: "basePrice must be a non-negative number." })
      }
      service.basePrice = numericPrice
    }
    if (active !== undefined) {
      service.active = Boolean(active)
    }

    await service.save()
    return res.status(200).json({
      message: "Service updated.",
      service: toServiceResponse(service),
    })
  } catch {
    return res.status(500).json({ message: "Unable to update service." })
  }
}

export { createService, getAdminServices, getServices, updateService }
