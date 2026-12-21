import mongoose from "mongoose"

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

class TransactionUnsupportedError extends Error {
  constructor(message = "Database transactions are not supported by this MongoDB deployment.") {
    super(message)
    this.name = "TransactionUnsupportedError"
    this.status = 500
  }
}

function isTransactionUnsupportedError(error) {
  if (error instanceof TransactionUnsupportedError) return true
  const message = String(error?.message || "")
  return (
    error?.code === 20 ||
    error?.codeName === "IllegalOperation" ||
    /transaction numbers are only allowed|replica set|mongos|does not support.*transaction|sessions are not supported/i.test(message)
  )
}

/**
 * Run a unit of database work inside a MongoDB transaction.
 * Fails with TransactionUnsupportedError if the server does not support transactions.
 */
async function runInTransaction(work) {
  let session
  try {
    session = await mongoose.startSession()
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      throw new TransactionUnsupportedError()
    }
    throw error
  }

  try {
    let result
    await session.withTransaction(async () => {
      result = await work(session)
    })
    return result
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      throw new TransactionUnsupportedError()
    }
    throw error
  } finally {
    await session.endSession()
  }
}

export { HttpError, TransactionUnsupportedError, isTransactionUnsupportedError, runInTransaction }
