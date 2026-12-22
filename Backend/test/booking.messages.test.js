import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import mongoose from "mongoose"
import Booking from "../src/models/Booking.model.js"
import BookingMessage from "../src/models/BookingMessage.model.js"
import Notification from "../src/models/Notification.model.js"
import {
  createBookingMessage,
  getBookingMessages,
} from "../src/controllers/booking.controller.js"
import { setIOForTest } from "../src/socket/index.js"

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

function makeChainableQuery(resolvedValue) {
  return {
    sort() {
      return this
    },
    populate() {
      return this
    },
    then(resolve, reject) {
      return Promise.resolve(resolvedValue).then(resolve, reject)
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

test("booking message model validates text and indexes booking chronology", () => {
  const textPath = BookingMessage.schema.path("text")
  assert.equal(textPath.options.required, true)
  assert.equal(textPath.options.trim, true)
  assert.equal(textPath.options.maxlength, 1000)

  const indexes = BookingMessage.schema.indexes()
  assert.ok(indexes.some(([fields]) => fields.booking === 1 && fields.createdAt === 1))
})

test("booking message endpoints validate the booking ID and message text", async () => {
  const getRes = createResponse()
  await getBookingMessages({
    params: { id: "not-an-object-id" },
    user: { id: "64b000000000000000000111", role: "customer" },
  }, getRes)
  assert.equal(getRes.statusCode, 400)

  const emptyRes = createResponse()
  await createBookingMessage({
    params: { id: "64b000000000000000000501" },
    user: { id: "64b000000000000000000511", role: "customer" },
    body: { text: "   " },
  }, emptyRes)
  assert.equal(emptyRes.statusCode, 400)

  const longRes = createResponse()
  await createBookingMessage({
    params: { id: "64b000000000000000000501" },
    user: { id: "64b000000000000000000511", role: "customer" },
    body: { text: "x".repeat(1001) },
  }, longRes)
  assert.equal(longRes.statusCode, 400)
})

test("only the booking customer or assigned provider can read or send messages", async () => {
  const bookingId = "64b000000000000000000502"
  const customerId = "64b000000000000000000512"
  const providerId = "64b000000000000000000522"
  const otherId = "64b000000000000000000532"
  const booking = {
    _id: { toString: () => bookingId },
    customer: customerId,
    provider: providerId,
    status: "Accepted",
  }
  stubMethod(Booking, "findById", () => makeChainableQuery(booking))

  const deniedGetRes = createResponse()
  await getBookingMessages({
    params: { id: bookingId },
    user: { id: otherId, role: "customer" },
  }, deniedGetRes)
  assert.equal(deniedGetRes.statusCode, 403)

  const deniedPostRes = createResponse()
  await createBookingMessage({
    params: { id: bookingId },
    user: { id: otherId, role: "provider" },
    body: { text: "Hello" },
  }, deniedPostRes)
  assert.equal(deniedPostRes.statusCode, 403)

  stubMethod(BookingMessage, "find", () => makeChainableQuery([]))
  const customerGetRes = createResponse()
  await getBookingMessages({
    params: { id: bookingId },
    user: { id: customerId, role: "customer" },
  }, customerGetRes)
  assert.equal(customerGetRes.statusCode, 200)
  assert.deepEqual(customerGetRes.body.messages, [])

  const providerGetRes = createResponse()
  await getBookingMessages({
    params: { id: bookingId },
    user: { id: providerId, role: "provider" },
  }, providerGetRes)
  assert.equal(providerGetRes.statusCode, 200)
})

test("messages require an assigned provider and remain readable after closed statuses", async () => {
  const bookingId = "64b000000000000000000503"
  const customerId = "64b000000000000000000513"
  const providerId = "64b000000000000000000523"

  stubMethod(Booking, "findById", () => makeChainableQuery({
    _id: { toString: () => bookingId },
    customer: customerId,
    provider: null,
    status: "Requested",
  }))
  const unassignedRes = createResponse()
  await createBookingMessage({
    params: { id: bookingId },
    user: { id: customerId, role: "customer" },
    body: { text: "Hello" },
  }, unassignedRes)
  assert.equal(unassignedRes.statusCode, 400)

  stubMethod(Booking, "findById", () => makeChainableQuery({
    _id: { toString: () => bookingId },
    customer: customerId,
    provider: providerId,
    status: "Completed",
  }))
  const closedPostRes = createResponse()
  await createBookingMessage({
    params: { id: bookingId },
    user: { id: providerId, role: "provider" },
    body: { text: "Too late" },
  }, closedPostRes)
  assert.equal(closedPostRes.statusCode, 400)

  stubMethod(BookingMessage, "find", () => makeChainableQuery([]))
  const closedGetRes = createResponse()
  await getBookingMessages({
    params: { id: bookingId },
    user: { id: customerId, role: "customer" },
  }, closedGetRes)
  assert.equal(closedGetRes.statusCode, 200)
  assert.deepEqual(closedGetRes.body.messages, [])
})

test("successful message send emits to both participants and stores a recipient notification", async () => {
  const bookingId = "64b000000000000000000504"
  const customerId = "64b000000000000000000514"
  const providerId = "64b000000000000000000524"
  const booking = {
    _id: { toString: () => bookingId },
    trackingNumber: "SH-2026-0004",
    customer: customerId,
    provider: providerId,
    status: "In Progress",
  }
  stubMethod(Booking, "findById", () => makeChainableQuery(booking))

  let storedMessage
  stubMethod(BookingMessage, "create", async (payload) => {
    assert.equal(payload.booking, booking._id)
    assert.equal(payload.sender, customerId)
    assert.equal(payload.text, "  On my way?  ".trim())
    storedMessage = {
      _id: { toString: () => "64b000000000000000000604" },
      ...payload,
      createdAt: new Date("2026-12-22T17:00:00.000Z"),
      updatedAt: new Date("2026-12-22T17:00:00.000Z"),
    }
    return storedMessage
  })

  let notificationPayload
  stubMethod(Notification, "create", async (payload) => {
    notificationPayload = payload
    return {
      _id: { toString: () => "64b000000000000000000704" },
      ...payload,
      createdAt: new Date("2026-12-22T17:00:00.000Z"),
    }
  })

  const rooms = []
  setIOForTest({
    to(room) {
      return {
        emit(event, payload) {
          rooms.push({ room, event, payload })
        },
      }
    },
  })

  const res = createResponse()
  await createBookingMessage({
    params: { id: bookingId },
    user: { id: customerId, role: "customer", username: "Customer" },
    body: { text: "  On my way?  " },
  }, res)

  assert.equal(res.statusCode, 201)
  assert.equal(res.body.chatMessage.text, "On my way?")
  assert.deepEqual(
    rooms.filter((entry) => entry.event === "message:new").map((entry) => entry.room),
    [`user:${customerId}`, `user:${providerId}`],
  )
  assert.equal(notificationPayload.user, providerId)
  assert.equal(notificationPayload.booking, bookingId)
  assert.equal(notificationPayload.type, "booking:message")
})
