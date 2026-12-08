import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import userModel from "../src/models/users.model.js"
import { updateProfile } from "../src/controllers/profile.controller.js"
import { PROFILE_FIELDS, validatePasswordChange, validateProfileUpdates } from "../src/utils/profile.validation.js"

const originalMethods = new Map()

function stubModelMethod(name, implementation) {
    if (!originalMethods.has(name)) originalMethods.set(name, userModel[name])
    userModel[name] = implementation
}

function createResponse() {
    return {
        statusCode: null,
        body: null,
        status(code) {
            this.statusCode = code
            return this
        },
        json(body) {
            this.body = body
            return this
        }
    }
}

afterEach(() => {
    for (const [name, implementation] of originalMethods) {
        userModel[name] = implementation
    }
    originalMethods.clear()
})

test("profile validation trims the name and ignores fields outside the editable list", () => {
    const result = validateProfileUpdates({
        name: "  Alice  ",
        phone: "+1 (415) 555-0132",
        bio: "  Hello  ",
        location: "  Oakland  ",
        email: "attacker@example.test",
        role: "admin",
        avatar: "https://example.test/avatar.png"
    })

    assert.deepEqual(PROFILE_FIELDS, ["name", "phone", "bio", "location"])
    assert.deepEqual(result, {
        updates: {
            username: "Alice",
            phone: "+1 (415) 555-0132",
            bio: "Hello",
            location: "Oakland"
        },
        message: null
    })
})

test("profile validation rejects invalid name, phone, bio, and location lengths", () => {
    for (const name of ["ab", "x".repeat(31)]) {
        assert.match(validateProfileUpdates({ name }).message, /Name/)
    }
    assert.match(validateProfileUpdates({ phone: "call me" }).message, /phone/)
    assert.match(validateProfileUpdates({ phone: "123456" }).message, /phone/)
    assert.match(validateProfileUpdates({ bio: "x".repeat(201) }).message, /Bio/)
    assert.match(validateProfileUpdates({ location: "x".repeat(101) }).message, /Location/)
})

test("password change validation requires both values and an eight-character new password", () => {
    assert.ok(validatePasswordChange({ currentPassword: "old", newPassword: "1234567" }))
    assert.ok(validatePasswordChange({ currentPassword: "", newPassword: "12345678" }))
    assert.equal(validatePasswordChange({ currentPassword: "old", newPassword: "12345678" }), null)
})

test("profile updates change only allowed fields and reject a name already in use", async () => {
    const user = {
        _id: { toString: () => "64b000000000000000000001" },
        username: "Before",
        email: "before@example.test",
        role: "user",
        password: "hash",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        save: async () => {}
    }
    let updateQuery
    stubModelMethod("findOne", async (query) => {
        updateQuery = query
        return null
    })
    stubModelMethod("findById", async () => user)

    const updateResponse = createResponse()
    await updateProfile({
        user: { id: user._id.toString() },
        body: { name: "  After  ", bio: "New bio", email: "changed@example.test", role: "admin" }
    }, updateResponse)

    assert.equal(updateResponse.statusCode, 200)
    assert.deepEqual(updateQuery, { username: "After", _id: { $ne: user._id.toString() } })
    assert.equal(user.username, "After")
    assert.equal(user.email, "before@example.test")
    assert.equal(user.role, "user")
    assert.equal(updateResponse.body.user.password, undefined)

    stubModelMethod("findOne", async () => ({ _id: "another-user" }))
    const conflictResponse = createResponse()
    await updateProfile({
        user: { id: user._id.toString() },
        body: { name: "Taken" }
    }, conflictResponse)

    assert.equal(conflictResponse.statusCode, 409)
    assert.deepEqual(conflictResponse.body, { message: "Name is already taken." })
})
