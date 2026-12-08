import multer from "multer"

const ALLOWED_DOCUMENT_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
])

const MAX_DOCUMENT_SIZE = 2 * 1024 * 1024
const MAX_DOCUMENT_COUNT = 3

const documentMulter = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE,
    files: MAX_DOCUMENT_COUNT,
  },
  fileFilter(_req, file, callback) {
    if (!ALLOWED_DOCUMENT_TYPES.has(file.mimetype)) {
      return callback(new Error("Documents must be PDF, JPG, or PNG files."))
    }
    return callback(null, true)
  },
})

function uploadProviderDocuments(req, res, next) {
  documentMulter.array("documents", MAX_DOCUMENT_COUNT)(req, res, (error) => {
    if (!error) return next()
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ message: "Each document must be 2 MB or smaller." })
      }
      if (error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({ message: "You can upload up to 3 documents." })
      }
    }
    return res.status(400).json({ message: error.message || "Invalid document upload." })
  })
}

export { ALLOWED_DOCUMENT_TYPES, MAX_DOCUMENT_COUNT, MAX_DOCUMENT_SIZE, uploadProviderDocuments }
