import mongoose from "mongoose"
import Booking from "../models/Booking.model.js"
import Payment, { generateReceiptNumber } from "../models/Payment.model.js"
import WalletTopup from "../models/WalletTopup.model.js"
import userModel from "../models/users.model.js"
import { extractId, normalizeRole } from "../middlewares/rbac.middleware.js"
import { notifyBookingPaid } from "../services/notification.service.js"
import { HttpError, isTransactionUnsupportedError, runInTransaction } from "../utils/transaction.js"

const MAX_TOPUP_AMOUNT = 50000

function getIdempotencyKey(req) {
  const rawKey = typeof req.get === "function" ? req.get("Idempotency-Key") : undefined
  return typeof rawKey === "string" ? rawKey.trim() : ""
}

function toPaymentResponse(payment) {
  const bookingObj = payment.booking && typeof payment.booking === "object" && payment.booking._id
    ? {
        id: payment.booking._id.toString(),
        trackingNumber: payment.booking.trackingNumber,
        status: payment.booking.status,
        price: payment.booking.price,
        category: payment.booking.category,
      }
    : extractId(payment.booking)

  return {
    id: payment._id.toString(),
    booking: bookingObj,
    customer: extractId(payment.customer),
    amount: payment.amount,
    status: payment.status,
    idempotencyKey: payment.idempotencyKey,
    receiptNumber: payment.receiptNumber,
    createdAt: payment.createdAt ?? null,
  }
}

function toBookingPaySummary(booking) {
  if (!booking) return null
  return {
    id: booking._id.toString(),
    trackingNumber: booking.trackingNumber,
    status: booking.status,
    price: booking.price,
    paymentStatus: booking.paymentStatus,
  }
}

async function getWallet(req, res) {
  try {
    const [user, payments] = await Promise.all([
      userModel.findById(req.user.id).select("walletBalance"),
      Payment.find({ customer: req.user.id })
        .sort({ createdAt: -1, _id: -1 })
        .limit(20)
        .populate("booking", "trackingNumber status price category"),
    ])

    if (!user) {
      return res.status(401).json({ message: "User session is no longer valid" })
    }

    return res.status(200).json({
      walletBalance: user.walletBalance ?? 0,
      payments: payments.map(toPaymentResponse),
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch wallet." })
  }
}

async function topupWallet(req, res) {
  const rawAmount = req.body?.amount
  const amount = Number(rawAmount)

  if (
    rawAmount === undefined ||
    rawAmount === null ||
    String(rawAmount).trim() === "" ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    return res.status(400).json({ message: "Top-up amount must be a positive number." })
  }
  if (amount > MAX_TOPUP_AMOUNT) {
    return res.status(400).json({ message: `Top-up amount cannot exceed ${MAX_TOPUP_AMOUNT}.` })
  }

  const idempotencyKey = getIdempotencyKey(req)
  if (!idempotencyKey) {
    return res.status(400).json({ message: "Idempotency-Key header is required." })
  }

  try {
    const existingTopup = await WalletTopup.findOne({ user: req.user.id, idempotencyKey })
    if (existingTopup) {
      return res.status(200).json({
        simulated: true,
        message: "Simulated wallet top-up successful.",
        amount: existingTopup.amount,
        walletBalance: existingTopup.walletBalance,
      })
    }

    const result = await runInTransaction(async (session) => {
      const replayInSession = await WalletTopup.findOne(
        { user: req.user.id, idempotencyKey },
        null,
        { session }
      )
      if (replayInSession) {
        return {
          simulated: true,
          message: "Simulated wallet top-up successful.",
          amount: replayInSession.amount,
          walletBalance: replayInSession.walletBalance,
        }
      }

      const updatedUser = await userModel.findByIdAndUpdate(
        req.user.id,
        { $inc: { walletBalance: amount } },
        { returnDocument: "after", projection: { walletBalance: 1 }, session }
      )

      if (!updatedUser) {
        throw new HttpError(401, "User session is no longer valid")
      }

      const nextBalance = updatedUser.walletBalance ?? 0
      await WalletTopup.create([{
        user: req.user.id,
        idempotencyKey,
        amount,
        walletBalance: nextBalance,
      }], { session })

      return {
        simulated: true,
        message: "Simulated wallet top-up successful.",
        amount,
        walletBalance: nextBalance,
      }
    })

    return res.status(200).json(result)
  } catch (error) {
    if (error?.code === 11000) {
      const replay = await WalletTopup.findOne({ user: req.user.id, idempotencyKey })
      if (replay) {
        return res.status(200).json({
          simulated: true,
          message: "Simulated wallet top-up successful.",
          amount: replay.amount,
          walletBalance: replay.walletBalance,
        })
      }
    }
    if (error instanceof HttpError) {
      return res.status(error.status).json({ message: error.message })
    }
    if (isTransactionUnsupportedError(error)) {
      return res.status(500).json({ message: error.message })
    }
    return res.status(500).json({ message: "Unable to top up wallet." })
  }
}

async function buildPaymentReplayResponse({ payment, bookingId, userId, session = null }) {
  if (extractId(payment.booking) !== bookingId) {
    throw new HttpError(409, "Idempotency-Key was already used for another booking.")
  }
  const options = session ? { session } : {}
  const [booking, user] = await Promise.all([
    Booking.findById(bookingId, null, options),
    userModel.findById(userId, { walletBalance: 1 }, options),
  ])
  return {
    status: 200,
    body: {
      message: payment.status === "success"
        ? "Payment successful."
        : "Insufficient wallet balance.",
      payment: toPaymentResponse(payment),
      booking: toBookingPaySummary(booking),
      walletBalance: user?.walletBalance ?? 0,
    },
    notify: false,
  }
}

async function payBooking(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID." })
  }

  const idempotencyKey = getIdempotencyKey(req)
  if (!idempotencyKey) {
    return res.status(400).json({ message: "Idempotency-Key header is required." })
  }

  try {
    const existingPayment = await Payment.findOne({ customer: req.user.id, idempotencyKey })
    if (existingPayment) {
      const replay = await buildPaymentReplayResponse({
        payment: existingPayment,
        bookingId: id,
        userId: req.user.id,
      })
      return res.status(replay.status).json(replay.body)
    }

    const txResult = await runInTransaction(async (session) => {
      const replayInSession = await Payment.findOne(
        { customer: req.user.id, idempotencyKey },
        null,
        { session }
      )
      if (replayInSession) {
        return buildPaymentReplayResponse({
          payment: replayInSession,
          bookingId: id,
          userId: req.user.id,
          session,
        })
      }

      const booking = await Booking.findById(id, null, { session })
      if (!booking) {
        throw new HttpError(404, "Booking not found.")
      }
      if (extractId(booking.customer) !== req.user.id) {
        throw new HttpError(403, "Forbidden")
      }
      if (booking.status === "Cancelled") {
        throw new HttpError(400, "Cancelled bookings cannot be paid.")
      }
      if (booking.paymentStatus === "paid") {
        throw new HttpError(409, "Booking is already paid.")
      }

      const amount = Number(booking.price)
      const receiptNumber = await generateReceiptNumber(undefined, { session })

      const debitedUser = await userModel.findOneAndUpdate(
        { _id: req.user.id, walletBalance: { $gte: amount } },
        { $inc: { walletBalance: -amount } },
        { returnDocument: "after", projection: { walletBalance: 1 }, session }
      )

      if (!debitedUser) {
        const [failedPayment] = await Payment.create([{
          booking: booking._id,
          customer: req.user.id,
          amount,
          status: "failed",
          idempotencyKey,
          receiptNumber,
        }], { session })

        return {
          status: 402,
          body: {
            message: "Insufficient wallet balance.",
            payment: toPaymentResponse(failedPayment),
          },
          notify: false,
        }
      }

      const updatedBooking = await Booking.findOneAndUpdate(
        { _id: booking._id, paymentStatus: "unpaid", status: { $ne: "Cancelled" } },
        { $set: { paymentStatus: "paid" } },
        { returnDocument: "after", session }
      )

      if (!updatedBooking) {
        throw new HttpError(409, "Booking is already paid or cancelled.")
      }

      const [payment] = await Payment.create([{
        booking: booking._id,
        customer: req.user.id,
        amount,
        status: "success",
        idempotencyKey,
        receiptNumber,
      }], { session })

      return {
        status: 200,
        body: {
          message: "Payment successful.",
          payment: toPaymentResponse(payment),
          booking: toBookingPaySummary(updatedBooking),
          walletBalance: debitedUser.walletBalance ?? 0,
        },
        notify: true,
        updatedBooking,
        payment,
      }
    })

    if (txResult.notify) {
      try {
        await notifyBookingPaid({ booking: txResult.updatedBooking, payment: txResult.payment })
      } catch (notifyError) {
        console.error("Failed to send payment notification:", notifyError?.message || notifyError)
      }
    }

    return res.status(txResult.status).json(txResult.body)
  } catch (error) {
    if (error?.code === 11000) {
      const replay = await Payment.findOne({ customer: req.user.id, idempotencyKey })
      if (replay) {
        try {
          const response = await buildPaymentReplayResponse({
            payment: replay,
            bookingId: id,
            userId: req.user.id,
          })
          return res.status(response.status).json(response.body)
        } catch (replayError) {
          if (replayError instanceof HttpError) {
            return res.status(replayError.status).json({ message: replayError.message })
          }
        }
      }
    }
    if (error instanceof HttpError) {
      return res.status(error.status).json({ message: error.message })
    }
    console.error("Failed to process booking payment:", error?.message || error)
    return res.status(500).json({
      message: isTransactionUnsupportedError(error)
        ? error.message
        : "Unable to process booking payment.",
    })
  }
}

async function getBookingReceipt(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID." })
  }

  try {
    const booking = await Booking.findById(id)
      .populate("service", "name category basePrice")
      .populate("customer", "username email")

    if (!booking) {
      return res.status(404).json({ message: "Booking not found." })
    }

    const role = normalizeRole(req.user.role)
    if (role !== "admin" && extractId(booking.customer) !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" })
    }

    const payment = await Payment.findOne({ booking: booking._id, status: "success" })
      .sort({ createdAt: -1, _id: -1 })

    if (booking.paymentStatus !== "paid" || !payment) {
      return res.status(404).json({ message: "Receipt not available until payment is completed." })
    }

    return res.status(200).json({
      receipt: {
        receiptNumber: payment.receiptNumber,
        trackingNumber: booking.trackingNumber,
        bookingId: booking._id.toString(),
        service: booking.service && typeof booking.service === "object"
          ? {
              id: booking.service._id?.toString(),
              name: booking.service.name,
              category: booking.service.category,
            }
          : null,
        customer: booking.customer && typeof booking.customer === "object"
          ? {
              id: booking.customer._id?.toString(),
              name: booking.customer.username,
              email: booking.customer.email,
            }
          : null,
        amount: payment.amount,
        status: payment.status,
        paymentStatus: booking.paymentStatus,
        paidAt: payment.createdAt,
      },
    })
  } catch {
    return res.status(500).json({ message: "Unable to fetch booking receipt." })
  }
}

export { MAX_TOPUP_AMOUNT, getBookingReceipt, getWallet, payBooking, topupWallet }
