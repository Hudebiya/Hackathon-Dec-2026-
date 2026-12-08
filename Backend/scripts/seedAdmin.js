import "dotenv/config"
import bcrypt from "bcryptjs"
import mongoose from "mongoose"
import userModel from "../src/models/users.model.js"

const resetPassword = process.argv.slice(2).includes("--reset-password")
const unexpectedArgs = process.argv.slice(2).filter((arg) => arg !== "--reset-password")
const requiredVariables = [
  "MONGODB_URI",
  "SEED_ADMIN_NAME",
  "SEED_ADMIN_EMAIL",
  "SEED_ADMIN_PASSWORD",
]
const missingVariables = requiredVariables.filter((name) => !process.env[name]?.trim())

if (unexpectedArgs.length) {
  console.error("Usage: npm run seed:admin [-- --reset-password]")
  process.exitCode = 1
} else if (missingVariables.length) {
  console.error(`Missing required environment variables: ${missingVariables.join(", ")}`)
  process.exitCode = 1
} else if (process.env.SEED_ADMIN_PASSWORD.length < 8) {
  console.error("SEED_ADMIN_PASSWORD must be at least 8 characters long.")
  process.exitCode = 1
} else {
  const name = process.env.SEED_ADMIN_NAME.trim()
  const email = process.env.SEED_ADMIN_EMAIL.trim()
  const password = process.env.SEED_ADMIN_PASSWORD
  const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

  try {
    await mongoose.connect(process.env.MONGODB_URI)
    const user = await userModel.findOne({
      email: { $regex: `^${escapedEmail}$`, $options: "i" },
    })

    if (user) {
      user.role = "admin"
      if (resetPassword) user.password = await bcrypt.hash(password, 10)
      await user.save()
      console.log(`Admin account ${email} is ready.`)
    } else {
      const hashedPassword = await bcrypt.hash(password, 10)
      await userModel.create({
        username: name,
        email,
        password: hashedPassword,
        role: "admin",
      })
      console.log(`Created admin account ${email}.`)
    }
  } catch {
    console.error("Unable to seed the admin account. Check the MongoDB connection and seed configuration.")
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
