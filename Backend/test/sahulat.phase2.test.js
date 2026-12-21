import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import jwt from "jsonwebtoken"
import mongoose from "mongoose"
import Booking from "../src/models/Booking.model.js"
import Counter from "../src/models/Counter.model.js"
import Notification from "../src/models/Notification.model.js"
import Payment from "../src/models/Payment.model.js"
import ProviderProfile from "../src/models/ProviderProfile.model.js"
import WalletTopup from "../src/models/WalletTopup.model.js"
import userModel from "../src/models/users.model.js"
import { markNotificationRead } from "../src/controllers/notification.controller.js"
import { rejectProvider, verifyProvider } from "../src/controllers/provider.controller.js"
import { getBookingReceipt, payBooking, topupWallet } from "../src/controllers/wallet.controller.js"
import { notifyBookingCreated, notifyBookingStatusChanged } from "../src/services/notification.service.js"
import { safeEmitToUser, setIOForTest, socketAuthMiddleware } from "../src/socket/index.js"

const stubs = []

function stubMethod(target, methodName, implementation) {
  stubs.push({ target, methodName, original: target[methodName] })
  target[methodName] = implementation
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
  setIOForTest(null)
  while (stubs.length) {
    const { target, methodName, original } = stubs.pop()
    target[methodName] = original
  }
})

function stubTransactionSession({ onCommit, onAbort } = {}) {
  const session = {
    committed: 0,
    aborted: 0,
    ended: 0,
    async withTransaction(fn) {
      try {
        await fn()
        this.committed += 1
        if (onCommit) onCommit()
      } catch (err) {
        this.aborted += 1
        if (onAbort) onAbort(err)
        throw err
      }
    },
    async endSession() {
      this.ended += 1
    },
  }
  stubMethod(mongoose, "startSession", async () => session)
  return session
}

test("payBooking is idempotent: retrying with the same Idempotency-Key charges only once", async () => {
  const bookingId = "64b000000000000000000501"
  const customerId = "64b000000000000000000511"
  const key = "idem-pay-001"
  let walletBalance = 5000
  let debitCalls = 0
  let paymentCreateCalls = 0
  let storedPayment = null
  const order = []
  const session = stubTransactionSession({ onCommit: () => order.push("commit") })
  const bookingDoc = {
    _id: { toString: () => bookingId },
    trackingNumber: "SH-2026-0001",
    customer: customerId,
    provider: null,
    status: "Requested",
    price: 1500,
    paymentStatus: "unpaid",
  }

  stubMethod(Counter, "findOneAndUpdate", async () => ({ key: "payment:2026", seq: 1 }))
  stubMethod(Payment, "findOne", async ({ customer, idempotencyKey }) => {
    if (storedPayment && storedPayment.customer === customer && storedPayment.idempotencyKey === idempotencyKey) {
      return storedPayment
    }
    return null
  })
  stubMethod(Booking, "findById", async () => bookingDoc)
  stubMethod(Payment, "create", async (payload, options) => {
    assert.ok(Array.isArray(payload))
    assert.equal(options.session, session)
    paymentCreateCalls += 1
    order.push("paymentCreate")
    storedPayment = {
      _id: { toString: () => "64b000000000000000000601" },
      ...payload[0],
      createdAt: new Date("2026-12-06T07:00:00.000Z"),
      async save() { return this },
    }
    return [storedPayment]
  })
  stubMethod(userModel, "findOneAndUpdate", async (_filter, _update, options) => {
    assert.equal(options.session, session)
    debitCalls += 1
    order.push("debit")
    walletBalance -= 1500
    return { _id: customerId, walletBalance }
  })
  stubMethod(userModel, "findById", () => ({
    select: async () => ({ _id: customerId, walletBalance }),
    walletBalance,
  }))
  stubMethod(Booking, "findOneAndUpdate", async (_filter, _update, options) => {
    assert.equal(options.session, session)
    order.push("bookingPaid")
    bookingDoc.paymentStatus = "paid"
    return bookingDoc
  })
  stubMethod(Notification, "create", async (payload) => {
    order.push("notify")
    return {
      _id: { toString: () => "64b000000000000000000701" },
      ...payload,
      createdAt: new Date(),
    }
  })

  const req = {
    params: { id: bookingId },
    user: { id: customerId, role: "customer" },
    get: (header) => (header.toLowerCase() === "idempotency-key" ? key : undefined),
  }

  const firstRes = createResponse()
  await payBooking(req, firstRes)
  assert.equal(firstRes.statusCode, 200)
  assert.equal(debitCalls, 1)
  assert.equal(paymentCreateCalls, 1)
  assert.equal(walletBalance, 3500)
  assert.equal(firstRes.body.payment.receiptNumber, "RCP-2026-0001")
  assert.equal(firstRes.body.booking.paymentStatus, "paid")
  assert.equal(session.committed, 1)
  assert.equal(session.ended, 1)
  assert.deepEqual(order, ["debit", "bookingPaid", "paymentCreate", "commit", "notify"])

  const secondRes = createResponse()
  await payBooking(req, secondRes)
  assert.equal(secondRes.statusCode, 200)
  assert.equal(debitCalls, 1)
  assert.equal(paymentCreateCalls, 1)
  assert.equal(walletBalance, 3500)
  assert.deepEqual(secondRes.body, firstRes.body)
})

test("payBooking returns 402 and marks payment failed on insufficient balance, and rejects cancelled/paid bookings", async () => {
  const bookingId = "64b000000000000000000502"
  const customerId = "64b000000000000000000512"
  let createdPayment = null

  stubTransactionSession()
  stubMethod(Counter, "findOneAndUpdate", async () => ({ key: "payment:2026", seq: 2 }))
  stubMethod(Payment, "findOne", async () => null)
  stubMethod(Booking, "findById", async () => ({
    _id: { toString: () => bookingId },
    trackingNumber: "SH-2026-0002",
    customer: customerId,
    status: "Requested",
    price: 2000,
    paymentStatus: "unpaid",
  }))
  stubMethod(Payment, "create", async (payload) => {
    createdPayment = {
      _id: { toString: () => "64b000000000000000000602" },
      ...payload[0],
      createdAt: new Date(),
      async save() { return this },
    }
    return [createdPayment]
  })
  stubMethod(userModel, "findOneAndUpdate", async () => null)

  const failRes = createResponse()
  await payBooking({
    params: { id: bookingId },
    user: { id: customerId, role: "customer" },
    get: () => "idem-low-balance",
  }, failRes)
  assert.equal(failRes.statusCode, 402)
  assert.equal(createdPayment.status, "failed")

  stubMethod(Booking, "findById", async () => ({
    _id: { toString: () => bookingId },
    customer: customerId,
    status: "Cancelled",
    price: 2000,
    paymentStatus: "unpaid",
  }))
  const cancelledRes = createResponse()
  await payBooking({
    params: { id: bookingId },
    user: { id: customerId, role: "customer" },
    get: () => "idem-cancelled",
  }, cancelledRes)
  assert.equal(cancelledRes.statusCode, 400)

  stubMethod(Booking, "findById", async () => ({
    _id: { toString: () => bookingId },
    customer: customerId,
    status: "Accepted",
    price: 2000,
    paymentStatus: "paid",
  }))
  const paidRes = createResponse()
  await payBooking({
    params: { id: bookingId },
    user: { id: customerId, role: "customer" },
    get: () => "idem-already-paid",
  }, paidRes)
  assert.equal(paidRes.statusCode, 409)
})

test("topupWallet requires Idempotency-Key, credits once on retry, enforces cap, and receipt checks ownership", async () => {
  const capRes = createResponse()
  await topupWallet({ user: { id: "u1" }, body: { amount: 100000 }, get: () => "idem-cap" }, capRes)
  assert.equal(capRes.statusCode, 400)

  const missingKeyRes = createResponse()
  await topupWallet({ user: { id: "u1" }, body: { amount: 2500 }, get: () => undefined }, missingKeyRes)
  assert.equal(missingKeyRes.statusCode, 400)
  assert.equal(missingKeyRes.body.message, "Idempotency-Key header is required.")

  const uniqueIndex = WalletTopup.schema.indexes().find(
    ([fields, opts]) => fields.user === 1 && fields.idempotencyKey === 1 && opts?.unique === true
  )
  assert.ok(uniqueIndex)

  let balance = 0
  let creditCalls = 0
  let storedTopup = null
  const session = stubTransactionSession()

  stubMethod(WalletTopup, "findOne", async ({ user, idempotencyKey }) => {
    if (storedTopup && storedTopup.user === user && storedTopup.idempotencyKey === idempotencyKey) {
      return storedTopup
    }
    return null
  })
  stubMethod(userModel, "findByIdAndUpdate", async (_id, update, options) => {
    assert.equal(options.session, session)
    creditCalls += 1
    balance += update.$inc.walletBalance
    return { walletBalance: balance }
  })
  stubMethod(WalletTopup, "create", async (docs, options) => {
    assert.ok(Array.isArray(docs))
    assert.equal(options.session, session)
    storedTopup = docs[0]
    return [storedTopup]
  })

  const topupReq = {
    user: { id: "u1" },
    body: { amount: 2500 },
    get: (header) => (header.toLowerCase() === "idempotency-key" ? "idem-topup-1" : undefined),
  }

  const okRes = createResponse()
  await topupWallet(topupReq, okRes)
  assert.equal(okRes.statusCode, 200)
  assert.equal(okRes.body.simulated, true)
  assert.equal(okRes.body.amount, 2500)
  assert.equal(okRes.body.walletBalance, 2500)
  assert.equal(creditCalls, 1)
  assert.equal(session.committed, 1)
  assert.equal(session.ended, 1)

  const retryRes = createResponse()
  await topupWallet(topupReq, retryRes)
  assert.equal(retryRes.statusCode, 200)
  assert.deepEqual(retryRes.body, okRes.body)
  assert.equal(creditCalls, 1)
  assert.equal(balance, 2500)

  const bookingId = "64b000000000000000000503"
  stubMethod(Booking, "findById", () => ({
    populate() { return this },
    then(resolve, reject) {
      return Promise.resolve({
        _id: { toString: () => bookingId },
        trackingNumber: "SH-2026-0003",
        customer: { _id: { toString: () => "owner-1" }, username: "Owner", email: "o@test.local" },
        service: { _id: { toString: () => "srv-1" }, name: "Plumbing", category: "home" },
        paymentStatus: "paid",
      }).then(resolve, reject)
    },
  }))

  const forbiddenReceiptRes = createResponse()
  await getBookingReceipt({ params: { id: bookingId }, user: { id: "other-2", role: "customer" } }, forbiddenReceiptRes)
  assert.equal(forbiddenReceiptRes.statusCode, 403)
})

test("notifications enforce owner-only read and Socket.IO authenticates JWT and safely no-ops when uninitialized", async () => {
  const notifId = "64b000000000000000000801"
  stubMethod(Notification, "findById", async () => ({
    _id: { toString: () => notifId },
    user: "owner-1",
    read: false,
    async save() { return this },
  }))

  const denyNotifRes = createResponse()
  await markNotificationRead({ params: { id: notifId }, user: { id: "stranger-2" } }, denyNotifRes)
  assert.equal(denyNotifRes.statusCode, 403)

  const prevSecret = process.env.JWT_SECRET_KEY
  process.env.JWT_SECRET_KEY = "socket-test-secret"
  try {
    let authErr = null
    socketAuthMiddleware({ handshake: { auth: {}, headers: {} } }, (err) => { authErr = err })
    assert.equal(authErr?.message, "Unauthorized")

    let okErr = null
    const validToken = jwt.sign({ id: "prov-1", role: "provider" }, "socket-test-secret")
    const socket = { handshake: { auth: { token: validToken }, headers: {} } }
    socketAuthMiddleware(socket, (err) => { okErr = err })
    assert.equal(okErr, undefined)
    assert.equal(socket.user.id, "prov-1")
  } finally {
    if (prevSecret === undefined) delete process.env.JWT_SECRET_KEY
    else process.env.JWT_SECRET_KEY = prevSecret
  }

  assert.equal(safeEmitToUser("prov-1", "booking:new", {}), false)

  const emitted = []
  setIOForTest({
    to(room) {
      return {
        emit(event, payload) {
          emitted.push({ room, event, payload })
        },
      }
    },
  })

  stubMethod(ProviderProfile, "find", () => ({
    select: async () => [{ user: "prov-1" }],
  }))
  stubMethod(Notification, "create", async (payload) => ({
    _id: { toString: () => "64b000000000000000000802" },
    ...payload,
    createdAt: new Date(),
  }))

  await notifyBookingCreated({
    booking: {
      id: "b1",
      trackingNumber: "SH-2026-0008",
      customer: "cust-1",
      category: "home",
      area: "Gulberg",
      status: "Requested",
      price: 1500,
    },
    serviceName: "Plumbing Repair",
  })

  await notifyBookingStatusChanged({
    booking: {
      id: "b1",
      trackingNumber: "SH-2026-0008",
      customer: "cust-1",
      provider: "prov-1",
      status: "Accepted",
    },
    previousStatus: "Requested",
    nextStatus: "Accepted",
    actorRole: "provider",
  })

  assert.ok(emitted.some((e) => e.room === "user:prov-1" && e.event === "booking:new"))
  assert.ok(emitted.some((e) => e.room === "user:prov-1" && e.event === "notification:new"))
  assert.ok(emitted.some((e) => e.room === "user:cust-1" && e.event === "booking:status"))
  assert.ok(emitted.some((e) => e.room === "user:prov-1" && e.event === "booking:status"))
  assert.ok(emitted.some((e) => e.room === "user:cust-1" && e.event === "notification:new"))
})

test("verifyProvider and rejectProvider store notifications and emit notification:new", async () => {
  const profileId = "64b000000000000000000901"
  const providerUserId = "64b000000000000000000911"
  const adminUserId = "64b000000000000000000921"
  const createdNotifications = []
  const emitted = []

  setIOForTest({
    to(room) {
      return {
        emit(event, payload) {
          emitted.push({ room, event, payload })
        },
      }
    },
  })

  stubMethod(Notification, "create", async (payload) => {
    const doc = {
      _id: { toString: () => `64b00000000000000000095${createdNotifications.length}` },
      ...payload,
      createdAt: new Date("2026-12-08T12:00:00.000Z"),
    }
    createdNotifications.push(doc)
    return doc
  })

  const makeProfile = () => ({
    _id: { toString: () => profileId },
    user: { _id: { toString: () => providerUserId }, username: "Sana", email: "sana@test.local" },
    categories: ["home"],
    areas: ["Gulberg"],
    bio: "Experienced technician",
    documents: [],
    status: "pending",
    rejectReason: "",
    reviewedBy: null,
    reviewedAt: null,
    async save() { return this },
    async populate() { return this },
  })

  stubMethod(ProviderProfile, "findById", async () => makeProfile())

  const verifyRes = createResponse()
  await verifyProvider({ params: { id: profileId }, user: { id: adminUserId, role: "admin" } }, verifyRes)
  assert.equal(verifyRes.statusCode, 200)
  assert.equal(verifyRes.body.provider.status, "verified")

  const rejectRes = createResponse()
  await rejectProvider({
    params: { id: profileId },
    user: { id: adminUserId, role: "admin" },
    body: { reason: "ID scan is blurry" },
  }, rejectRes)
  assert.equal(rejectRes.statusCode, 200)
  assert.equal(rejectRes.body.provider.status, "rejected")

  assert.equal(createdNotifications.length, 2)
  assert.equal(createdNotifications[0].user, providerUserId)
  assert.equal(createdNotifications[0].type, "provider:verified")
  assert.equal(createdNotifications[0].message, "Your provider profile has been verified.")
  assert.equal(createdNotifications[1].user, providerUserId)
  assert.equal(createdNotifications[1].type, "provider:rejected")
  assert.equal(createdNotifications[1].message, "Your provider profile was rejected: ID scan is blurry")

  assert.equal(emitted.length, 2)
  assert.equal(emitted[0].room, `user:${providerUserId}`)
  assert.equal(emitted[0].event, "notification:new")
  assert.equal(emitted[0].payload.notification.message, "Your provider profile has been verified.")
  assert.equal(emitted[1].room, `user:${providerUserId}`)
  assert.equal(emitted[1].event, "notification:new")
  assert.equal(emitted[1].payload.notification.message, "Your provider profile was rejected: ID scan is blurry")
})
