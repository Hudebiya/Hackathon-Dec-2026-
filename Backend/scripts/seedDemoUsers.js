import "dotenv/config"
import bcrypt from "bcryptjs"
import mongoose from "mongoose"
import userModel, { ROLES } from "../src/models/users.model.js"

const missingVariables = ["MONGODB_URI", "SEED_DEMO_USER_PASSWORD"].filter(
  (name) => !process.env[name]?.trim()
)

if (missingVariables.length) {
  console.error(`Missing required environment variables: ${missingVariables.join(", ")}`)
  process.exitCode = 1
} else {
  const DEMO_USERS = [
    {
      name: (process.env.SEED_DEMO_USER_NAME || "Demo User").trim(),
      email: (process.env.SEED_DEMO_USER_EMAIL || "demo.user@gmail.com").trim(),
      password: process.env.SEED_DEMO_USER_PASSWORD,
      role: "user",
    },
  ]

  try {
    await mongoose.connect(process.env.MONGODB_URI)

    for (const demoUser of DEMO_USERS) {
      const email = demoUser.email.trim().toLowerCase()
      if (!ROLES.includes(demoUser.role)) continue

      const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      const user = await userModel.findOne({
        email: { $regex: `^${escapedEmail}$`, $options: "i" },
      })
      const password = await bcrypt.hash(demoUser.password, 10)

      if (user) {
        user.username = demoUser.name
        user.email = email
        user.password = password
        user.role = demoUser.role
        await user.save()
        console.log(`updated ${email}`)
      } else {
        await userModel.create({
          username: demoUser.name,
          email,
          password,
          role: demoUser.role,
        })
        console.log(`created ${email}`)
      }
    }
  } catch {
    console.error("Unable to seed demo users.")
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
