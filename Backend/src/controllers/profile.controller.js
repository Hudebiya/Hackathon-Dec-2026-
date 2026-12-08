import bcrypt from "bcryptjs"
import userModel from "../models/users.model.js"
import uploadFile from "../../services/storage.service.js"
import { toPublicUser } from "../utils/public-user.js"
import { validatePasswordChange, validateProfileUpdates } from "../utils/profile.validation.js"

function isDuplicateKeyError(error) {
    return error?.code === 11000
}

async function getProfile(req, res) {
    try {
        const user = await userModel.findById(req.user.id).select("-password")
        if (!user) return res.status(401).json({ message: "User session is no longer valid" })
        return res.status(200).json({ user: toPublicUser(user) })
    } catch {
        return res.status(500).json({ message: "Unable to fetch profile." })
    }
}

async function updateProfile(req, res) {
    const { updates, message } = validateProfileUpdates(req.body)
    if (message) return res.status(400).json({ message })

    try {
        if (updates.username) {
            const existing = await userModel.findOne({
                username: updates.username,
                _id: { $ne: req.user.id }
            })
            if (existing) return res.status(409).json({ message: "Name is already taken." })
        }

        const user = await userModel.findById(req.user.id)
        if (!user) return res.status(401).json({ message: "User session is no longer valid" })
        Object.assign(user, updates)
        await user.save()
        return res.status(200).json({ user: toPublicUser(user) })
    } catch (error) {
        if (isDuplicateKeyError(error)) {
            return res.status(409).json({ message: "Name is already taken." })
        }
        return res.status(500).json({ message: "Unable to update profile." })
    }
}

async function setProfileAvatar(req, res) {
    if (!req.file) return res.status(400).json({ message: "An avatar image is required." })

    try {
        const user = await userModel.findById(req.user.id)
        if (!user) return res.status(401).json({ message: "User session is no longer valid" })
        const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[req.file.mimetype]
        const uploaded = await uploadFile(req.file.buffer, undefined, {
            folder: "avatars",
            fileName: `avatar-${Date.now()}.${extension}`
        })
        if (!uploaded?.url) throw new Error("ImageKit did not return an avatar URL.")

        user.avatar = uploaded.url
        await user.save()
        return res.status(200).json({ user: toPublicUser(user) })
    } catch {
        return res.status(500).json({ message: "Unable to upload avatar." })
    }
}

async function clearProfileAvatar(req, res) {
    try {
        const user = await userModel.findById(req.user.id)
        if (!user) return res.status(401).json({ message: "User session is no longer valid" })
        user.avatar = ""
        await user.save()
        return res.status(200).json({ user: toPublicUser(user) })
    } catch {
        return res.status(500).json({ message: "Unable to clear avatar." })
    }
}

async function updateProfilePassword(req, res) {
    const validationMessage = validatePasswordChange(req.body)
    if (validationMessage) return res.status(400).json({ message: validationMessage })

    try {
        const user = await userModel.findById(req.user.id)
        if (!user) return res.status(401).json({ message: "User session is no longer valid" })
        if (!user.password) {
            return res.status(400).json({ message: "This account does not have a password. Sign in with Google." })
        }
        const isCurrentPasswordValid = await bcrypt.compare(req.body.currentPassword, user.password)
        if (!isCurrentPasswordValid) {
            return res.status(400).json({ message: "Current password is incorrect" })
        }

        user.password = await bcrypt.hash(req.body.newPassword, 10)
        await user.save()
        return res.status(200).json({ message: "Password updated successfully." })
    } catch {
        return res.status(500).json({ message: "Unable to update password." })
    }
}

export { clearProfileAvatar, getProfile, setProfileAvatar, updateProfile, updateProfilePassword }
