import assert from "node:assert/strict"
import http from "node:http"
import { afterEach, test } from "node:test"
import express from "express"
import jwt from "jsonwebtoken"
import mongoose from "mongoose"
import Booking from "../src/models/Booking.model.js"
import BookingStatusHistory, { IMMUTABLE_HISTORY_ERROR } from "../src/models/BookingStatusHistory.model.js"
import Counter, { formatTrackingNumber, generateTrackingNumber } from "../src/models/Counter.model.js"
import Notification from "../src/models/Notification.model.js"
import ProviderProfile from "../src/models/ProviderProfile.model.js"
import Service from "../src/models/Service.model.js"
import userModel from "../src/models/users.model.js"
import { handleGoogleVerify } from "../src/config/passport.js"
import { registerUser } from "../src/controllers/auth.controller.js"
import {
  createBooking,
  getBookingById,
  getBookingHistory,
  updateBookingStatus,
} from "../src/controllers/booking.controller.js"
import { canAccessBooking, requireRole } from "../src/middlewares/rbac.middleware.js"
import adminRoutes from "../src/routes/admin.routes.js"
import { evaluateBookingTransition } from "../src/utils/booking.transitions.js"

const stubs = []

function stubMethod(target, methodName, implementation) {
  stubs.push({ target, methodName, original: target[methodName] })
  target[methodName] = implementation
}

function createResponse() {
  return {
    statusCode: null,
    body: null,
    cookies: {},
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
    cookie(name, value) {
      this.cookies[name] = value
      return this
    },
  }
}

function makeChainableQuery(resolvedValue) {
  return {
    session() {
      return this
    },
    populate() {
      return this
    },
    sort() {
      return this
    },
    then(resolve, reject) {
      return Promise.resolve(resolvedValue).then(resolve, reject)
    },
  }
}

function stubTransactionSession({ onCommit, onAbort } = {}) {
  const session = {
    inTransaction: false,
    committed: 0,
    aborted: 0,
    ended: 0,
    async withTransaction(fn) {
      this.inTransaction = true
      try {
        await fn()
        this.committed += 1
        if (onCommit) onCommit()
      } catch (err) {
        this.aborted += 1
        if (onAbort) onAbort(err)
        throw err
      } finally {
        this.inTransaction = false
      }
    },
    async endSession() {
      this.ended += 1
    },
  }
  stubMethod(mongoose, "startSession", async () => session)
  return session
}

afterEach(() => {
  while (stubs.length) {
    const { target, methodName, original } = stubs.pop()
    target[methodName] = original
  }
})

test("tracking number formats sequence zero-padded to 4 digits and uses atomic Counter $inc", async () => {
  assert.equal(formatTrackingNumber(1, 2026), "SH-2026-0001")
  assert.equal(formatTrackingNumber(42, 2026), "SH-2026-0042")
  assert.equal(formatTrackingNumber(10000, 2026), "SH-2026-10000")

  let receivedFilter
  let receivedUpdate
  let receivedOptions
  stubMethod(Counter, "findOneAndUpdate", async (filter, update, options) => {
    receivedFilter = filter
    receivedUpdate = update
    receivedOptions = options
    return { key: filter.key, seq: 7 }
  })

  const trackingNumber = await generateTrackingNumber(2026)
  assert.equal(trackingNumber, "SH-2026-0007")
  assert.deepEqual(receivedFilter, { key: "booking:2026" })
  assert.deepEqual(receivedUpdate, { $inc: { seq: 1 } })
  assert.equal(receivedOptions.upsert, true)
})

test("createBooking rejects past scheduledAt and accepts future scheduledAt", async () => {
  const serviceId = "64b000000000000000000201"
  const bookingId = "64b000000000000000000202"
  const customerId = "64b000000000000000000203"
  const service = {
    _id: { toString: () => serviceId },
    name: "Plumbing",
    category: "home",
    basePrice: 1500,
    active: true,
  }
  const booking = {
    _id: { toString: () => bookingId },
    trackingNumber: "SH-2026-0001",
    customer: customerId,
    provider: null,
    service,
    category: "home",
    area: "Gulberg",
    address: "45 Street",
    scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
    notes: "",
    status: "Requested",
    price: 1500,
    paymentStatus: "unpaid",
  }
  let serviceLookupCalls = 0

  stubMethod(Service, "findById", async () => {
    serviceLookupCalls += 1
    return service
  })
  stubMethod(Counter, "findOneAndUpdate", async () => ({ key: "booking:2026", seq: 1 }))
  stubMethod(Booking, "create", async () => booking)
  stubMethod(Booking, "findById", () => makeChainableQuery(booking))
  stubMethod(BookingStatusHistory, "create", async () => ({}))
  stubMethod(ProviderProfile, "find", () => ({ select: async () => [] }))

  const request = (scheduledAt) => ({
    user: { id: customerId, role: "customer" },
    body: { serviceId, area: "Gulberg", address: "45 Street", scheduledAt },
  })

  const pastResponse = createResponse()
  await createBooking(request(new Date(Date.now() - 60 * 1000).toISOString()), pastResponse)
  assert.equal(pastResponse.statusCode, 400)
  assert.deepEqual(pastResponse.body, { message: "Please choose a future date and time." })
  assert.equal(serviceLookupCalls, 0)

  const futureResponse = createResponse()
  await createBooking(request(new Date(Date.now() + 60 * 60 * 1000).toISOString()), futureResponse)
  assert.equal(futureResponse.statusCode, 201)
  assert.equal(futureResponse.body.booking.scheduledAt, booking.scheduledAt)
  assert.equal(serviceLookupCalls, 1)
})

test("transition rules allow valid provider lifecycle and reject skips, cancellations, or unverified accept", () => {
  const customerId = "64b000000000000000000010"
  const providerId = "64b000000000000000000020"
  const verifiedProfile = { status: "verified", categories: ["home"], areas: ["Gulberg"] }
  const pendingProfile = { status: "pending", categories: ["home"], areas: ["Gulberg"] }

  const requestedBooking = {
    customer: customerId,
    provider: null,
    category: "home",
    area: "Gulberg",
    status: "Requested",
  }

  assert.equal(
    evaluateBookingTransition({
      booking: requestedBooking,
      nextStatus: "Accepted",
      actor: { id: providerId, role: "provider" },
      providerProfile: pendingProfile,
    }).status,
    403
  )

  const acceptDecision = evaluateBookingTransition({
    booking: requestedBooking,
    nextStatus: "Accepted",
    actor: { id: providerId, role: "provider" },
    providerProfile: verifiedProfile,
  })
  assert.deepEqual(acceptDecision, { allowed: true, assignProvider: true })

  assert.equal(
    evaluateBookingTransition({
      booking: requestedBooking,
      nextStatus: "In Progress",
      actor: { id: providerId, role: "provider" },
      providerProfile: verifiedProfile,
    }).status,
    403
  )

  const acceptedBooking = { ...requestedBooking, provider: providerId, status: "Accepted" }
  assert.equal(
    evaluateBookingTransition({
      booking: acceptedBooking,
      nextStatus: "Completed",
      actor: { id: providerId, role: "provider" },
      providerProfile: verifiedProfile,
    }).status,
    400
  )
  assert.equal(
    evaluateBookingTransition({
      booking: acceptedBooking,
      nextStatus: "On the way",
      actor: { id: providerId, role: "provider" },
      providerProfile: verifiedProfile,
    }).allowed,
    true
  )

  const onTheWayBooking = { ...acceptedBooking, status: "On the way" }
  assert.equal(
    evaluateBookingTransition({
      booking: onTheWayBooking,
      nextStatus: "In Progress",
      actor: { id: providerId, role: "provider" },
      providerProfile: verifiedProfile,
    }).allowed,
    true
  )

  const inProgressBooking = { ...acceptedBooking, status: "In Progress" }
  assert.equal(
    evaluateBookingTransition({
      booking: inProgressBooking,
      nextStatus: "Completed",
      actor: { id: providerId, role: "provider" },
      providerProfile: verifiedProfile,
    }).allowed,
    true
  )

  assert.equal(
    evaluateBookingTransition({
      booking: acceptedBooking,
      nextStatus: "Cancelled",
      actor: { id: providerId, role: "provider" },
      providerProfile: verifiedProfile,
    }).status,
    403
  )
})

test("customer and admin can cancel only from Requested or Accepted", () => {
  const customerId = "64b000000000000000000010"
  const adminId = "64b000000000000000000099"

  for (const status of ["Requested", "Accepted"]) {
    const booking = { customer: customerId, status }
    assert.equal(
      evaluateBookingTransition({
        booking,
        nextStatus: "Cancelled",
        actor: { id: customerId, role: "user" },
      }).allowed,
      true
    )
    assert.equal(
      evaluateBookingTransition({
        booking,
        nextStatus: "Cancelled",
        actor: { id: adminId, role: "admin" },
      }).allowed,
      true
    )
  }

  for (const status of ["On the way", "In Progress", "Completed", "Cancelled"]) {
    const booking = { customer: customerId, status }
    assert.equal(
      evaluateBookingTransition({
        booking,
        nextStatus: "Cancelled",
        actor: { id: customerId, role: "customer" },
      }).status,
      400
    )
    assert.equal(
      evaluateBookingTransition({
        booking,
        nextStatus: "Cancelled",
        actor: { id: adminId, role: "admin" },
      }).status,
      400
    )
  }
})

test("RBAC and booking ownership deny unauthorized actors", async () => {
  let calledNext = false
  requireRole("customer")({ user: { id: "u1", role: "user" } }, createResponse(), () => {
    calledNext = true
  })
  assert.equal(calledNext, true)

  const forbiddenRoleRes = createResponse()
  requireRole("provider")({ user: { id: "u1", role: "customer" } }, forbiddenRoleRes, assert.fail)
  assert.equal(forbiddenRoleRes.statusCode, 403)

  const bookingId = "64b000000000000000000101"
  const ownerId = "64b000000000000000000011"
  const otherCustomerId = "64b000000000000000000012"
  const assignedProviderId = "64b000000000000000000021"
  const otherProviderId = "64b000000000000000000022"

  const bookingDoc = {
    _id: { toString: () => bookingId },
    trackingNumber: "SH-2026-0001",
    customer: { _id: { toString: () => ownerId }, username: "Owner", email: "o@test.local" },
    provider: { _id: { toString: () => assignedProviderId }, username: "Pro", email: "p@test.local" },
    service: { _id: { toString: () => "64b000000000000000000201" }, name: "Plumbing", category: "home", basePrice: 1500 },
    category: "home",
    area: "Gulberg",
    address: "123 Main",
    scheduledAt: new Date("2026-12-10T10:00:00.000Z"),
    status: "Accepted",
    price: 1500,
    paymentStatus: "unpaid",
  }

  assert.equal(canAccessBooking({ id: ownerId, role: "customer" }, bookingDoc), true)
  assert.equal(canAccessBooking({ id: assignedProviderId, role: "provider" }, bookingDoc), true)
  assert.equal(canAccessBooking({ id: "admin1", role: "admin" }, bookingDoc), true)
  assert.equal(canAccessBooking({ id: otherCustomerId, role: "customer" }, bookingDoc), false)
  assert.equal(canAccessBooking({ id: otherProviderId, role: "provider" }, bookingDoc), false)

  stubMethod(Booking, "findById", () => makeChainableQuery(bookingDoc))

  const denyCustomerRes = createResponse()
  await getBookingById({ params: { id: bookingId }, user: { id: otherCustomerId, role: "customer" } }, denyCustomerRes)
  assert.equal(denyCustomerRes.statusCode, 403)

  const denyProviderHistoryRes = createResponse()
  await getBookingHistory({ params: { id: bookingId }, user: { id: otherProviderId, role: "provider" } }, denyProviderHistoryRes)
  assert.equal(denyProviderHistoryRes.statusCode, 403)

  const denyProviderStatusRes = createResponse()
  stubTransactionSession()
  stubMethod(ProviderProfile, "findOne", async () => ({ status: "verified", categories: ["home"], areas: ["Gulberg"] }))
  await updateBookingStatus({
    params: { id: bookingId },
    user: { id: otherProviderId, role: "provider" },
    body: { status: "On the way" },
  }, denyProviderStatusRes)
  assert.equal(denyProviderStatusRes.statusCode, 403)
})

test("BookingStatusHistory is append-only at schema level and records transitions", async () => {
  for (const field of ["booking", "status", "changedBy", "role", "note", "at"]) {
    assert.equal(BookingStatusHistory.schema.path(field).options.immutable, true)
  }

  const existingDoc = new BookingStatusHistory({
    booking: "64b000000000000000000101",
    status: "Requested",
    changedBy: "64b000000000000000000011",
    role: "customer",
    note: "Initial",
  })
  existingDoc.isNew = false
  await assert.rejects(() => existingDoc.save(), { message: IMMUTABLE_HISTORY_ERROR })

  await assert.rejects(
    () => BookingStatusHistory.updateOne({ _id: existingDoc._id }, { $set: { note: "Tampered" } }),
    { message: IMMUTABLE_HISTORY_ERROR }
  )
  await assert.rejects(
    () => BookingStatusHistory.findOneAndUpdate({ _id: existingDoc._id }, { $set: { status: "Completed" } }),
    { message: IMMUTABLE_HISTORY_ERROR }
  )
  await assert.rejects(
    () => BookingStatusHistory.deleteOne({ _id: existingDoc._id }),
    { message: IMMUTABLE_HISTORY_ERROR }
  )

  const bookingId = "64b000000000000000000105"
  const providerId = "64b000000000000000000025"
  const customerId = "64b000000000000000000015"
  let createdHistoryPayload = null
  const eventsOrder = []

  const session = stubTransactionSession({
    onCommit: () => eventsOrder.push("commit"),
  })

  const requestedBooking = {
    _id: { toString: () => bookingId },
    trackingNumber: "SH-2026-0005",
    customer: customerId,
    provider: null,
    service: "64b000000000000000000201",
    category: "home",
    area: "Gulberg",
    address: "45 Street",
    scheduledAt: new Date("2026-12-10T10:00:00.000Z"),
    status: "Requested",
    price: 1500,
    paymentStatus: "unpaid",
  }
  const acceptedBooking = { ...requestedBooking, provider: providerId, status: "Accepted" }

  let findCall = 0
  stubMethod(Booking, "findById", () => {
    findCall += 1
    return findCall === 1 ? makeChainableQuery(requestedBooking) : makeChainableQuery(acceptedBooking)
  })
  stubMethod(ProviderProfile, "findOne", async () => ({
    status: "verified",
    categories: ["home"],
    areas: ["Gulberg"],
  }))
  stubMethod(Booking, "findOneAndUpdate", async (_filter, _update, options) => {
    assert.equal(options.session, session)
    eventsOrder.push("bookingUpdate")
    return acceptedBooking
  })
  stubMethod(BookingStatusHistory, "create", async (payload, options) => {
    assert.ok(Array.isArray(payload))
    assert.equal(options.session, session)
    eventsOrder.push("historyCreate")
    createdHistoryPayload = payload[0]
    return [{
      _id: { toString: () => "64b000000000000000000301" },
      ...payload[0],
    }]
  })
  stubMethod(Notification, "create", async (payload) => {
    eventsOrder.push("notify")
    return {
      _id: { toString: () => "64b000000000000000000401" },
      ...payload,
      createdAt: new Date(),
    }
  })

  const res = createResponse()
  await updateBookingStatus({
    params: { id: bookingId },
    user: { id: providerId, role: "provider" },
    body: { status: "Accepted", note: "On my schedule" },
  }, res)

  assert.equal(res.statusCode, 200)
  assert.equal(session.committed, 1)
  assert.equal(session.ended, 1)
  assert.deepEqual(eventsOrder, ["bookingUpdate", "historyCreate", "commit", "notify"])
  assert.equal(createdHistoryPayload.status, "Accepted")
  assert.equal(createdHistoryPayload.changedBy, providerId)
  assert.equal(createdHistoryPayload.role, "provider")
  assert.equal(createdHistoryPayload.note, "On my schedule")
})

test("failed booking status write leaves no history row and aborts without notifications", async () => {
  const bookingId = "64b000000000000000000106"
  const providerId = "64b000000000000000000026"
  const customerId = "64b000000000000000000016"
  let historyCreateCalls = 0
  let notificationCalls = 0

  const session = stubTransactionSession()
  stubMethod(Booking, "findById", () => makeChainableQuery({
    _id: { toString: () => bookingId },
    trackingNumber: "SH-2026-0006",
    customer: customerId,
    provider: null,
    category: "home",
    area: "Gulberg",
    status: "Requested",
  }))
  stubMethod(ProviderProfile, "findOne", async () => ({
    status: "verified",
    categories: ["home"],
    areas: ["Gulberg"],
  }))
  stubMethod(Booking, "findOneAndUpdate", async () => {
    throw new Error("Write failed")
  })
  stubMethod(BookingStatusHistory, "create", async () => {
    historyCreateCalls += 1
    return []
  })
  stubMethod(Notification, "create", async () => {
    notificationCalls += 1
    return {}
  })

  const failRes = createResponse()
  await updateBookingStatus({
    params: { id: bookingId },
    user: { id: providerId, role: "provider" },
    body: { status: "Accepted" },
  }, failRes)

  assert.equal(failRes.statusCode, 500)
  assert.equal(historyCreateCalls, 0)
  assert.equal(notificationCalls, 0)
  assert.equal(session.aborted, 1)
  assert.equal(session.committed, 0)
  assert.equal(session.ended, 1)

  const session2 = stubTransactionSession()
  stubMethod(Booking, "findOneAndUpdate", async () => null)
  const conflictRes = createResponse()
  await updateBookingStatus({
    params: { id: bookingId },
    user: { id: providerId, role: "provider" },
    body: { status: "Accepted" },
  }, conflictRes)

  assert.equal(conflictRes.statusCode, 409)
  assert.equal(historyCreateCalls, 0)
  assert.equal(notificationCalls, 0)
  assert.equal(session2.aborted, 1)
  assert.equal(session2.ended, 1)

  const session3 = stubTransactionSession()
  stubMethod(Booking, "findOneAndUpdate", async () => ({
    _id: { toString: () => bookingId },
    status: "Accepted",
  }))
  stubMethod(BookingStatusHistory, "create", async () => {
    throw new Error("History insert failed")
  })
  const historyFailRes = createResponse()
  await updateBookingStatus({
    params: { id: bookingId },
    user: { id: providerId, role: "provider" },
    body: { status: "Accepted" },
  }, historyFailRes)

  assert.equal(historyFailRes.statusCode, 500)
  assert.equal(notificationCalls, 0)
  assert.equal(session3.aborted, 1)
  assert.equal(session3.committed, 0)
  assert.equal(session3.ended, 1)

  const unsupportedSession = {
    async withTransaction() {
      const err = new Error("Transaction numbers are only allowed on a replica set member or mongos")
      err.code = 20
      throw err
    },
    async endSession() {},
  }
  stubMethod(mongoose, "startSession", async () => unsupportedSession)
  const unsupportedRes = createResponse()
  await updateBookingStatus({
    params: { id: bookingId },
    user: { id: providerId, role: "provider" },
    body: { status: "Accepted" },
  }, unsupportedRes)
  assert.equal(unsupportedRes.statusCode, 500)
  assert.match(unsupportedRes.body.message, /transactions are not supported/i)
})

test("registerUser enforces ADMIN_INVITE_CODE for admin signup", async () => {
  const prevInvite = process.env.ADMIN_INVITE_CODE
  const prevSecret = process.env.JWT_SECRET_KEY
  process.env.ADMIN_INVITE_CODE = "test-invite-secret"
  process.env.JWT_SECRET_KEY = "test-jwt-secret"

  try {
    const badRes = createResponse()
    await registerUser({
      body: {
        username: "BadAdmin",
        email: "badadmin@test.local",
        password: "Password123!",
        role: "admin",
        inviteCode: "wrong-code",
      },
    }, badRes)
    assert.equal(badRes.statusCode, 403)

    let createdRole
    stubMethod(userModel, "findOne", async () => null)
    stubMethod(userModel, "create", async (doc) => {
      createdRole = doc.role
      return {
        _id: { toString: () => "64b000000000000000000901" },
        ...doc,
        createdAt: new Date(),
      }
    })

    const goodRes = createResponse()
    await registerUser({
      body: {
        username: "GoodAdmin",
        email: "goodadmin@test.local",
        password: "Password123!",
        role: "admin",
        inviteCode: "test-invite-secret",
      },
    }, goodRes)
    assert.equal(goodRes.statusCode, 201)
    assert.equal(createdRole, "admin")
    assert.equal(goodRes.body.user.role, "admin")
  } finally {
    if (prevInvite === undefined) delete process.env.ADMIN_INVITE_CODE
    else process.env.ADMIN_INVITE_CODE = prevInvite
    if (prevSecret === undefined) delete process.env.JWT_SECRET_KEY
    else process.env.JWT_SECRET_KEY = prevSecret
  }
})

test("registerUser falls back to customer for disallowed signup roles", async () => {
  const prevSecret = process.env.JWT_SECRET_KEY
  process.env.JWT_SECRET_KEY = "test-jwt-secret"

  try {
    assert.equal(userModel.schema.path("role").options.default, "customer")

    let createdRole
    stubMethod(userModel, "findOne", async () => null)
    stubMethod(userModel, "create", async (doc) => {
      createdRole = doc.role
      return {
        _id: { toString: () => "64b000000000000000000902" },
        ...doc,
        createdAt: new Date(),
      }
    })

    const response = createResponse()
    await registerUser({
      body: {
        username: "FallbackCustomer",
        email: "fallback@test.local",
        password: "Password123!",
        role: "user",
      },
    }, response)

    assert.equal(response.statusCode, 201)
    assert.equal(createdRole, "customer")
    assert.equal(response.body.user.role, "customer")
  } finally {
    if (prevSecret === undefined) delete process.env.JWT_SECRET_KEY
    else process.env.JWT_SECRET_KEY = prevSecret
  }
})

test("public register with role admin and no invite code becomes customer", async () => {
  const prevSecret = process.env.JWT_SECRET_KEY
  process.env.JWT_SECRET_KEY = "test-jwt-secret"

  try {
    let createdRole
    stubMethod(userModel, "findOne", async () => null)
    stubMethod(userModel, "create", async (doc) => {
      createdRole = doc.role
      return {
        _id: { toString: () => "64b000000000000000000903" },
        ...doc,
        createdAt: new Date(),
      }
    })

    const response = createResponse()
    await registerUser({
      body: {
        username: "PublicAdminAttempt",
        email: "publicadmin@test.local",
        password: "Password123!",
        role: "admin",
      },
    }, response)

    assert.equal(response.statusCode, 201)
    assert.equal(createdRole, "customer")
    assert.equal(response.body.user.role, "customer")
  } finally {
    if (prevSecret === undefined) delete process.env.JWT_SECRET_KEY
    else process.env.JWT_SECRET_KEY = prevSecret
  }
})

test("Google OAuth creates new users with customer role", async () => {
  let createdDoc
  stubMethod(userModel, "findOne", async () => null)
  stubMethod(userModel, "exists", async () => null)
  stubMethod(userModel, "create", async (doc) => {
    createdDoc = doc
    return {
      _id: { toString: () => "64b000000000000000000904" },
      ...doc,
    }
  })

  let verifyError = null
  let verifiedUser = null
  await handleGoogleVerify(
    "access-token",
    "refresh-token",
    {
      id: "google-sub-123",
      displayName: "Google User",
      emails: [{ value: "google.user@test.local" }],
      photos: [{ value: "https://example.test/avatar.png" }],
    },
    (err, user) => {
      verifyError = err
      verifiedUser = user
    }
  )

  assert.equal(verifyError, null)
  assert.equal(createdDoc.role, "customer")
  assert.equal(verifiedUser.role, "customer")
})

test("a customer token cannot call admin routes", async () => {
  const prevSecret = process.env.JWT_SECRET_KEY
  process.env.JWT_SECRET_KEY = "test-jwt-secret"

  const testApp = express()
  testApp.use(express.json())
  testApp.use("/api/admin", adminRoutes)

  const server = http.createServer(testApp)
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))

  try {
    const { port } = server.address()
    const customerToken = jwt.sign(
      { id: "64b000000000000000000905", role: "customer" },
      process.env.JWT_SECRET_KEY,
      { expiresIn: "1h" }
    )

    const statsRes = await fetch(`http://127.0.0.1:${port}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    })
    assert.equal(statsRes.status, 403)
    assert.deepEqual(await statsRes.json(), { message: "Forbidden" })

    const bookingsRes = await fetch(`http://127.0.0.1:${port}/api/admin/bookings`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    })
    assert.equal(bookingsRes.status, 403)
    assert.deepEqual(await bookingsRes.json(), { message: "Forbidden" })
  } finally {
    await new Promise((resolve) => server.close(resolve))
    if (prevSecret === undefined) delete process.env.JWT_SECRET_KEY
    else process.env.JWT_SECRET_KEY = prevSecret
  }
})
