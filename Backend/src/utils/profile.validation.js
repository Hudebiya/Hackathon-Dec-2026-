const PROFILE_FIELDS = Object.freeze(["name", "phone", "bio", "location"])

function validateProfileUpdates(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { updates: null, message: "A valid profile body is required." }
    }

    const updates = {}
    for (const field of PROFILE_FIELDS) {
        if (!Object.hasOwn(body, field)) continue
        if (typeof body[field] !== "string") {
            return { updates: null, message: `${field} must be a string.` }
        }

        const value = body[field].trim()
        if (field === "name") {
            if (value.length < 3 || value.length > 30) {
                return { updates: null, message: "Name must be between 3 and 30 characters." }
            }
            updates.username = value
        } else if (field === "phone") {
            const digitCount = (value.match(/\d/g) || []).length
            if (
                value.length > 30 ||
                (value !== "" && (!/^[+()\d.\-\s]+$/.test(value) || digitCount < 7 || digitCount > 15))
            ) {
                return { updates: null, message: "Enter a valid phone number." }
            }
            updates.phone = value
        } else if (field === "bio") {
            if (value.length > 200) {
                return { updates: null, message: "Bio must be 200 characters or fewer." }
            }
            updates.bio = value
        } else {
            if (value.length > 100) {
                return { updates: null, message: "Location must be 100 characters or fewer." }
            }
            updates.location = value
        }
    }

    return { updates, message: null }
}

function validatePasswordChange(body) {
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        typeof body.currentPassword !== "string" ||
        !body.currentPassword ||
        typeof body.newPassword !== "string" ||
        body.newPassword.length < 8
    ) {
        return "Current password and a new password of at least 8 characters are required."
    }
    return null
}

export { PROFILE_FIELDS, validatePasswordChange, validateProfileUpdates }
