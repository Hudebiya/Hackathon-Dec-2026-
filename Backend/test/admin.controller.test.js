import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { afterEach, test } from "node:test"
import userModel from "../src/models/users.model.js"
import Booking from "../src/models/Booking.model.js"
import Payment from "../src/models/Payment.model.js"
import ProviderProfile from "../src/models/ProviderProfile.model.js"
import {
  createAdminUser,
  deleteAdminUser,
  getAdminBookings,
  getAdminStats,
  getAdminUsers,
  updateAdminUserRole,
} from "../src/controllers/admin.controller.js"
import { authenticateAdminToken, requireAdmin } from "../src/middlewares/auth.middleware.js"

const originalMethods = []

function stubModelMethod(model, name, implementation) {
  originalMethods.push([model, name, model[name]])
  model[name] = implementation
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
    },
  }
}

afterEach(() => {
  for (const [model, name, implementation] of originalMethods) {
    model[name] = implementation
  }
  originalMethods.length = 0
})

test("admin stats count users by role and only recent registrations", async () => {
  let recentUserFilter
  stubModelMethod(userModel, "countDocuments", async (filter) => {
    if (!filter) return 12
    recentUserFilter = filter
    return 3
  })
  stubModelMethod(userModel, "aggregate", async () => [
    { _id: "user", count: 10 },
    { _id: "admin", count: 2 },
  ])
  stubModelMethod(Booking, "countDocuments", async () => 6)
  stubModelMethod(Booking, "aggregate", async (pipeline) => {
    const groupField = pipeline[0].$group._id
    if (groupField === "$status") return [{ _id: "Completed", count: 2 }]
    if (groupField === "$category") return [{ _id: "home", count: 4 }]
    return [{ _id: "Lahore", count: 6 }]
  })
  stubModelMethod(Payment, "aggregate", async (pipeline) => {
    assert.deepEqual(pipeline[0], { $match: { status: "success" } })
    return [{ total: 2500, last7Days: 500 }]
  })
  stubModelMethod(ProviderProfile, "aggregate", async () => [
    { _id: "verified", count: 3 },
  ])

  const before = Date.now()
  const response = createResponse()
  await getAdminStats({}, response)
  const after = Date.now()

  assert.equal(response.statusCode, 200)
  assert.equal(response.body.totalUsers, 12)
  assert.deepEqual(response.body.usersByRole, {
    user: 10,
    admin: 2,
    customer: 0,
    provider: 0,
  })
  assert.equal(response.body.newUsersLast7Days, 3)
  assert.equal(response.body.totalBookings, 6)
  assert.deepEqual(response.body.bookingsByStatus, {
    Requested: 0,
    Accepted: 0,
    "On the way": 0,
    "In Progress": 0,
    Completed: 2,
    Cancelled: 0,
  })
  assert.deepEqual(response.body.bookingsByCategory, { home: 4, health: 0 })
  assert.deepEqual(response.body.bookingsByArea, { Lahore: 6 })
  assert.deepEqual(response.body.revenue, {
    total: 2500,
    last7Days: 500,
    currency: "PKR",
    simulated: true,
  })
  assert.deepEqual(response.body.providersByStatus, {
    pending: 0,
    verified: 3,
    rejected: 0,
  })
  assert.ok(recentUserFilter.createdAt.$gte.getTime() >= before - 7 * 24 * 60 * 60 * 1000)
  assert.ok(recentUserFilter.createdAt.$gte.getTime() <= after - 7 * 24 * 60 * 60 * 1000)
})

test("admin booking listing filters, caps page size, and returns the admin row shape", async () => {
  const scheduledAt = new Date("2026-03-11T09:30:00.000Z")
  const createdAt = new Date("2026-03-10T12:00:00.000Z")
  let filter
  let requestedSkip
  let requestedLimit
  let requestedSort
  const booking = {
    trackingNumber: "TRK-1234",
    service: { name: "Home cleaning" },
    category: "home",
    area: "Lahore",
    status: "Completed",
    price: 2500,
    paymentStatus: "paid",
    customer: { username: "Alice", email: "alice@example.test" },
    provider: { username: "Bilal" },
    scheduledAt,
    createdAt,
  }
  stubModelMethod(Booking, "find", (query) => {
    filter = query
    return {
      populate() { return this },
      sort(value) { requestedSort = value; return this },
      skip(value) { requestedSkip = value; return this },
      limit(value) { requestedLimit = value; return Promise.resolve([booking]) },
    }
  })
  stubModelMethod(Booking, "countDocuments", async () => 51)

  const response = createResponse()
  await getAdminBookings({
    query: {
      q: "TRK+",
      status: "Completed",
      category: "home",
      area: "Lah+",
      from: "2026-03-01T00:00:00.000Z",
      to: "2026-03-31T23:59:59.999Z",
      page: "2",
      limit: "100",
    },
  }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(filter.trackingNumber.source, "TRK\\+")
  assert.equal(filter.trackingNumber.flags, "i")
  assert.equal(filter.status, "Completed")
  assert.equal(filter.category, "home")
  assert.equal(filter.area.source, "Lah\\+")
  assert.equal(filter.createdAt.$gte.toISOString(), "2026-03-01T00:00:00.000Z")
  assert.equal(filter.createdAt.$lte.toISOString(), "2026-03-31T23:59:59.999Z")
  assert.equal(requestedSkip, 50)
  assert.equal(requestedLimit, 50)
  assert.deepEqual(requestedSort, { createdAt: -1, _id: -1 })
  assert.deepEqual(response.body, {
    bookings: [{
      trackingNumber: "TRK-1234",
      service: "Home cleaning",
      category: "home",
      area: "Lahore",
      status: "Completed",
      price: 2500,
      paymentStatus: "paid",
      customer: { name: "Alice", email: "alice@example.test" },
      provider: "Bilal",
      scheduledAt,
      createdAt,
    }],
    total: 51,
    page: 2,
    pages: 2,
  })
})

test("admin booking listing supports date-only bounds, empty optional filters, and scheduledAt null fallback", async () => {
  let filter
  stubModelMethod(Booking, "find", (query) => {
    filter = query
    return {
      populate() { return this },
      sort() { return this },
      skip() { return this },
      limit() {
        return Promise.resolve([{
          trackingNumber: "SH-2026-0009",
          service: null,
          category: "health",
          area: "Karachi",
          status: "Requested",
          price: 1800,
          paymentStatus: "unpaid",
          customer: null,
          provider: null,
        }])
      },
    }
  })
  stubModelMethod(Booking, "countDocuments", async () => 1)

  const response = createResponse()
  await getAdminBookings({
    query: {
      status: "",
      category: "",
      from: "2026-03-01",
      to: "2026-03-31",
    },
  }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(filter.status, undefined)
  assert.equal(filter.category, undefined)
  assert.equal(filter.createdAt.$gte.toISOString(), "2026-03-01T00:00:00.000Z")
  assert.equal(filter.createdAt.$lte.toISOString(), "2026-03-31T23:59:59.999Z")
  assert.equal(response.body.bookings[0].scheduledAt, null)
  assert.equal(response.body.bookings[0].createdAt, null)
})

test("admin booking listing rejects invalid filters and date ranges", async () => {
  const invalidFilterResponse = createResponse()
  await getAdminBookings({ query: { status: "Unknown" } }, invalidFilterResponse)
  assert.equal(invalidFilterResponse.statusCode, 400)

  const invalidRangeResponse = createResponse()
  await getAdminBookings({
    query: { from: "2026-03-10", to: "2026-03-01" },
  }, invalidRangeResponse)
  assert.equal(invalidRangeResponse.statusCode, 400)
})

test("admin user listing caps page size and returns only the public user shape", async () => {
  const createdAt = new Date("2026-01-01T00:00:00.000Z")
  const passwordHash = randomBytes(32).toString("hex")
  const document = {
    _id: { toString: () => "64b000000000000000000001" },
    username: "Alice",
    email: "alice@example.test",
    role: "user",
    createdAt,
    password: passwordHash,
  }
  let filter
  let requestedSkip
  let requestedLimit
  stubModelMethod(userModel, "find", (query) => {
    filter = query
    return {
      select(selection) {
        assert.equal(selection, "-password -__v")
        return this
      },
      sort(sort) {
        assert.deepEqual(sort, { createdAt: -1, _id: -1 })
        return this
      },
      skip(value) {
        requestedSkip = value
        return this
      },
      limit(value) {
        requestedLimit = value
        return Promise.resolve([document])
      },
    }
  })
  stubModelMethod(userModel, "countDocuments", async () => 1)

  const response = createResponse()
  await getAdminUsers({
    query: { search: "alice+", role: "user", page: "2", limit: "100" },
  }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(requestedSkip, 50)
  assert.equal(requestedLimit, 50)
  assert.equal(filter.$or[0].username.source, "alice\\+")
  assert.deepEqual(response.body, {
    users: [{
      id: "64b000000000000000000001",
      name: "Alice",
      username: "Alice",
      email: "alice@example.test",
      role: "user",
      createdAt,
    }],
    total: 1,
    page: 2,
    pages: 1,
  })
})

test("admin user creation hashes the password and maps name to username", async () => {
  let createdUser
  const inputPassword = randomBytes(16).toString("base64")
  stubModelMethod(userModel, "findOne", async () => null)
  stubModelMethod(userModel, "create", async (user) => {
    createdUser = user
    return {
      ...user,
      _id: { toString: () => "64b000000000000000000002" },
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
    }
  })

  const response = createResponse()
  await createAdminUser({
    body: {
      name: "New Admin",
      email: "ADMIN@example.test",
      password: inputPassword,
      role: "admin",
    },
  }, response)

  assert.equal(response.statusCode, 201)
  assert.equal(createdUser.username, "New Admin")
  assert.equal(createdUser.email, "admin@example.test")
  assert.notEqual(createdUser.password, inputPassword)
  assert.equal(response.body.user.password, undefined)
  assert.equal(response.body.user.username, "New Admin")
})

test("the last admin cannot be demoted or deleted", async () => {
  const targetId = "64b000000000000000000003"
  let deleted = false
  let saved = false
  const admin = {
    _id: { toString: () => targetId },
    username: "Last Admin",
    email: "admin@example.test",
    role: "admin",
    save: async () => { saved = true },
    deleteOne: async () => { deleted = true },
  }
  stubModelMethod(userModel, "findById", async () => admin)
  stubModelMethod(userModel, "countDocuments", async () => 1)

  const demotionResponse = createResponse()
  await updateAdminUserRole({
    params: { id: targetId },
    body: { role: "user" },
    user: { id: "64b000000000000000000004" },
  }, demotionResponse)

  const deletionResponse = createResponse()
  await deleteAdminUser({
    params: { id: targetId },
    user: { id: "64b000000000000000000004" },
  }, deletionResponse)

  assert.equal(demotionResponse.statusCode, 409)
  assert.equal(deletionResponse.statusCode, 409)
  assert.equal(saved, false)
  assert.equal(deleted, false)
})

test("admin authentication errors and non-admin access use message-only responses", () => {
  const unauthenticatedResponse = createResponse()
  authenticateAdminToken({
    get: () => undefined,
    cookies: {},
  }, unauthenticatedResponse, assert.fail)
  assert.equal(unauthenticatedResponse.statusCode, 401)
  assert.deepEqual(unauthenticatedResponse.body, { message: "Unauthorized" })

  const forbiddenResponse = createResponse()
  requireAdmin({ user: { role: "user" } }, forbiddenResponse, assert.fail)
  assert.equal(forbiddenResponse.statusCode, 403)
  assert.deepEqual(forbiddenResponse.body, { message: "Forbidden" })
})
