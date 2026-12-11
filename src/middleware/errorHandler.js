const env = require('../config/env')
const AppError = require('../utils/AppError')

/**
 * Handles requests to undefined API routes.
 */
function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404))
}

/**
 * Centralized Express error handler translating operational, Mongoose, and JSON errors
 * into consistent HTTP status codes and clean JSON responses.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    })
  }

  // Malformed JSON payload from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ message: 'Malformed JSON request body.' })
  }

  // Mongoose duplicate key error (e.g., unique email or eventCode)
  if (err?.code === 11000) {
    const duplicateField = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'resource'
    const message =
      duplicateField === 'eventCode'
        ? 'Event code already exists.'
        : duplicateField === 'email'
          ? 'An account with this email already exists.'
          : `Duplicate value for ${duplicateField}.`
    return res.status(409).json({ message })
  }

  // Mongoose validation error
  if (err?.name === 'ValidationError') {
    const errors = Object.fromEntries(
      Object.entries(err.errors || {}).map(([field, detail]) => [field, detail.message]),
    )
    return res.status(400).json({
      message: 'Validation failed.',
      errors,
    })
  }

  // Mongoose invalid ObjectId cast error
  if (err?.name === 'CastError') {
    return res.status(400).json({ message: `Invalid ${err.path || 'identifier'} format.` })
  }

  if (env.nodeEnv !== 'test') {
    // Log unexpected internal errors without leaking internals to the client
    console.error('[Unhandled Error]', err)
  }

  return res.status(500).json({
    message: 'An unexpected internal server error occurred.',
  })
}

module.exports = {
  notFoundHandler,
  errorHandler,
}
