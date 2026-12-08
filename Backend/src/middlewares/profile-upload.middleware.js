import multer from "multer"

const allowedAvatarTypes = new Set(["image/jpeg", "image/png", "image/webp"])
const avatarMulter = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter(_req, file, callback) {
        if (!allowedAvatarTypes.has(file.mimetype)) {
            return callback(new Error("Avatar must be a JPEG, PNG, or WebP image."))
        }
        return callback(null, true)
    }
})

function uploadAvatar(req, res, next) {
    avatarMulter.single("avatar")(req, res, (error) => {
        if (!error) return next()
        if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
            return res.status(413).json({ message: "Avatar must be 2 MB or smaller." })
        }
        return res.status(400).json({ message: error.message || "Invalid avatar upload." })
    })
}

export { uploadAvatar }
