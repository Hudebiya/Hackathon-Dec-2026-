import "dotenv/config"
import path from "node:path"
import { pathToFileURL } from "node:url"
import bcrypt from "bcryptjs"
import mongoose from "mongoose"
import ProviderProfile from "../src/models/ProviderProfile.model.js"
import Service from "../src/models/Service.model.js"
import userModel from "../src/models/users.model.js"

const DEFAULT_SAHULAT_SERVICES = Object.freeze([
  {
    name: "Plumbing Repair & Leak Fix",
    category: "home",
    description: "Pipe leak inspection, faucet replacement, and drainage clearing at home.",
    basePrice: 1500,
    active: true,
  },
  {
    name: "Electrical Wiring & Diagnostics",
    category: "home",
    description: "Breaker fault checks, switchboard repair, and safe appliance wiring.",
    basePrice: 1800,
    active: true,
  },
  {
    name: "AC Tune-Up & Gas Refill",
    category: "home",
    description: "Split/inverter AC filter wash, coil cleaning, and cooling inspection.",
    basePrice: 2800,
    active: true,
  },
  {
    name: "Deep Home Cleaning",
    category: "home",
    description: "Full-room sanitization, kitchen degreasing, and bathroom deep clean.",
    basePrice: 3500,
    active: true,
  },
  {
    name: "Home Nursing Visit",
    category: "health",
    description: "Certified nurse visit for wound dressing, injections, and IV care.",
    basePrice: 2200,
    active: true,
  },
  {
    name: "Physiotherapy Session",
    category: "health",
    description: "45-minute guided mobility, posture, and post-injury rehab session at home.",
    basePrice: 3000,
    active: true,
  },
  {
    name: "Doctor Home Consultation",
    category: "health",
    description: "General physician home visit for acute checkups and prescriptions.",
    basePrice: 4000,
    active: true,
  },
  {
    name: "Elderly Care & Vitals Check",
    category: "health",
    description: "Blood pressure, glucose monitoring, and medication support at home.",
    basePrice: 2000,
    active: true,
  },
])

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

async function upsertUser({ username, email, password, role }) {
  const normalizedEmail = email.trim().toLowerCase()
  const escapedEmail = escapeRegex(normalizedEmail)
  const existing = await userModel.findOne({
    $or: [
      { email: { $regex: `^${escapedEmail}$`, $options: "i" } },
      { username },
    ],
  })
  const hashedPassword = await bcrypt.hash(password, 10)

  if (existing) {
    existing.username = username
    existing.email = normalizedEmail
    existing.password = hashedPassword
    existing.role = role
    await existing.save()
    return { user: existing, action: "updated" }
  }

  const created = await userModel.create({
    username,
    email: normalizedEmail,
    password: hashedPassword,
    role,
  })
  return { user: created, action: "created" }
}

/**
 * Seed default Sahulat home and health services idempotently.
 */
async function seedSahulatServices() {
  const results = []
  for (const item of DEFAULT_SAHULAT_SERVICES) {
    const service = await Service.findOneAndUpdate(
      { name: item.name, category: item.category },
      { $set: item },
      { returnDocument: "after", upsert: true, runValidators: true }
    )
    results.push(service)
  }
  return results
}

const REQUIRED_SEED_PASSWORDS = Object.freeze([
  "SEED_CUSTOMER_PASSWORD",
  "SEED_PROVIDER_PASSWORD",
  "SEED_ADMIN_PASSWORD",
])

function getMissingSeedVariables({ includeMongoUri = false } = {}) {
  const required = includeMongoUri
    ? ["MONGODB_URI", ...REQUIRED_SEED_PASSWORDS]
    : [...REQUIRED_SEED_PASSWORDS]
  return required.filter((name) => !process.env[name]?.trim())
}

/**
 * Seed Sahulat services and one account per role (customer, verified provider, admin).
 */
async function seedSahulat() {
  const missingPasswords = getMissingSeedVariables()
  if (missingPasswords.length) {
    throw new Error(`Missing required environment variables: ${missingPasswords.join(", ")}`)
  }

  const services = await seedSahulatServices()

  const customerSeed = {
    username: (process.env.SEED_CUSTOMER_NAME || "Sahulat Customer").trim(),
    email: (process.env.SEED_CUSTOMER_EMAIL || "customer@sahulat.local").trim(),
    password: process.env.SEED_CUSTOMER_PASSWORD,
    role: "customer",
  }
  const providerSeed = {
    username: (process.env.SEED_PROVIDER_NAME || "Sahulat Provider").trim(),
    email: (process.env.SEED_PROVIDER_EMAIL || "provider@sahulat.local").trim(),
    password: process.env.SEED_PROVIDER_PASSWORD,
    role: "provider",
  }
  const adminSeed = {
    username: (process.env.SEED_ADMIN_NAME || "Sahulat Admin").trim(),
    email: (process.env.SEED_ADMIN_EMAIL || "admin@sahulat.local").trim(),
    password: process.env.SEED_ADMIN_PASSWORD,
    role: "admin",
  }

  const customerRes = await upsertUser(customerSeed)
  const providerRes = await upsertUser(providerSeed)
  const adminRes = await upsertUser(adminSeed)

  const providerProfile = await ProviderProfile.findOneAndUpdate(
    { user: providerRes.user._id },
    {
      $set: {
        user: providerRes.user._id,
        categories: ["home", "health"],
        areas: ["Gulberg", "DHA", "Model Town", "Johar Town", "Bahria Town", "Clifton", "F-7", "G-11"],
        bio: "Verified Sahulat multi-service specialist.",
        status: "verified",
        rejectReason: "",
        reviewedBy: adminRes.user._id,
        reviewedAt: new Date(),
      },
    },
    { returnDocument: "after", upsert: true, runValidators: true }
  )

  return {
    services,
    users: [
      { role: customerRes.user.role, email: customerRes.user.email, action: customerRes.action },
      { role: providerRes.user.role, email: providerRes.user.email, action: providerRes.action, providerStatus: providerProfile.status },
      { role: adminRes.user.role, email: adminRes.user.email, action: adminRes.action },
    ],
  }
}

const isDirectExecution = process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url

if (isDirectExecution) {
  const missingVariables = getMissingSeedVariables({ includeMongoUri: true })
  if (missingVariables.length) {
    console.error(`Missing required environment variables: ${missingVariables.join(", ")}`)
    process.exitCode = 1
  } else {
    try {
      await mongoose.connect(process.env.MONGODB_URI)
      const summary = await seedSahulat()
      console.log(`Seeded ${summary.services.length} Sahulat services.`)
      for (const account of summary.users) {
        const extra = account.providerStatus ? ` (provider profile: ${account.providerStatus})` : ""
        console.log(`${account.action} ${account.role}: ${account.email}${extra}`)
      }
    } catch (error) {
      console.error("Unable to seed Sahulat data:", error?.message || error)
      process.exitCode = 1
    } finally {
      try {
        await mongoose.disconnect()
      } catch {
        console.error("Unable to disconnect from MongoDB.")
        process.exitCode = 1
      }
    }
  }
}

export { DEFAULT_SAHULAT_SERVICES, seedSahulat, seedSahulatServices }
