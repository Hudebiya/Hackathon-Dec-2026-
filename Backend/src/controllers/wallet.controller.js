import mongoose from "mongoose"
import Booking from "../models/Booking.model.js"
import Payment, { generateReceiptNumber } from "../models/Payment.model.js"
import userModel from "../models/users.model.js"
import { extractId, normalizeRole } from "../middlewares/rbac.middleware.js"
import { notifyBookingPaid } from "../services/notification.service.js"

const MAX_TOPUP_AMOUNT = 50000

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

  try {
    const updatedUser = await userModel.findByIdAndUpdate(
      req.user.id,
      { $inc: { walletBalance: amount } },
      { returnDocument: "after", projection: { walletBalance: 1 } }
    )

    if (!updatedUser) {
      return res.status(401).json({ message: "User session is no longer valid" })
    }

    return res.status(200).json({
      simulated: true,
      message: "Simulated wallet top-up successful.",
      amount,
      walletBalance: updatedUser.walletBalance ?? 0,
    })
  } catch {
    return res.status(500).json({ message: "Unable to top up wallet." })
  }
}

async function payBooking(req, res) {
  const { id } = req.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid booking ID." })
  }

  const rawKey = req.get("Idempotency-Key")
  const idempotencyKey = typeof rawKey === "string" ? rawKey.trim() : ""
  if (!idempotencyKey) {
    return res.status(400).json({ message: "Idempotency-Key header is required." })
  }

  try {
    const existingPayment = await Payment.findOne({ customer: req.user.id, idempotencyKey })
    if (existingPayment) {
      if (extractId(existingPayment.booking) !== id) {
        return res.status(409).json({ message: "Idempotency-Key was already used for another booking." })
      }
      const [booking, user] = await Promise.all([
        Booking.findById(id),
        userModel.findById(req.user.id).select("walletBalance"),
      ])
      return res.status(200).json({
        message: existingPayment.status === "success"
          ? "Payment successful."
          : "Insufficient wallet balance.",
        payment: toPaymentResponse(existingPayment),
        booking: toBookingPaySummary(booking),
        walletBalance: user?.walletBalance ?? 0,
      })
    }

    const booking = await Booking.findById(id)
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." })
    }
    if (extractId(booking.customer) !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" })
    }
    if (booking.status === "Cancelled") {
      return res.status(400).json({ message: "Cancelled bookings cannot be paid." })
    }
    if (booking.paymentStatus === "paid") {
      return res.status(409).json({ message: "Booking is already paid." })
    }

    const amount = Number(booking.price)
    const receiptNumber = await generateReceiptNumber()

    let payment
    try {
      payment = await Payment.create({
        booking: booking._id,
        customer: req.user.id,
        amount,
        status: "success",
        idempotencyKey,
        receiptNumber,
      })
    } catch (error) {
      if (error?.code === 11000) {
        const replay = await Payment.findOne({ customer: req.user.id, idempotencyKey })
        if (replay) {
          const user = await userModel.findById(req.user.id).select("walletBalance")
          return res.status(200).json({
            message: replay.status === "success"
              ? "Payment successful."
              : "Insufficient wallet balance.",
            payment: toPaymentResponse(replay),
            booking: toBookingPaySummary(booking),
            walletBalance: user?.walletBalance ?? 0,
          })
        }
      }
      throw error
    }

    const debitedUser = await userModel.findOneAndUpdate(
      { _id: req.user.id, walletBalance: { $gte: amount } },
      { $inc: { walletBalance: -amount } },
      { returnDocument: "after", projection: { walletBalance: 1 } }
    )

    if (!debitedUser) {
      payment.status = "failed"
      await payment.save()
      return res.status(402).json({
        message: "Insufficient wallet balance.",
        payment: toPaymentResponse(payment),
      })
    }

    const updatedBooking = await Booking.findOneAndUpdate(
      { _id: booking._id, paymentStatus: "unpaid", status: { $ne: "Cancelled" } },
      { $set: { paymentStatus: "paid" } },
      { returnDocument: "after" }
    )

    if (!updatedBooking) {
      await userModel.findOneAndUpdate(
        { _id: req.user.id },
        { $inc: { walletBalance: amount } }
      )
      payment.status = "failed"
      await payment.save()
      return res.status(409).json({ message: "Booking is already paid or cancelled." })
    }

    try {
      await notifyBookingPaid({ booking: updatedBooking, payment })
    } catch (notifyError) {
      console.error("Failed to send payment notification:", notifyError?.message || notifyError)
    }

    return res.status(200).json({
      message: "Payment successful.",
      payment: toPaymentResponse(payment),
      booking: toBookingPaySummary(updatedBooking),
      walletBalance: debitedUser.walletBalance ?? 0,
    })
  } catch (error) {
    console.error("Failed to process booking payment:", error?.message || error)
    return res.status(500).json({ message: "Unable to process booking payment." })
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
