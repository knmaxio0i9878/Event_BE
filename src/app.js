const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const mongoose = require('mongoose')
const env = require('./config/env')
const authRoutes = require('./routes/authRoutes')
const eventRoutes = require('./routes/eventRoutes')
const bookingRoutes = require('./routes/bookingRoutes')
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler')

/**
 * Creates and configures the Express application instance.
 * Exported separately from server startup so tests can run against it cleanly.
 */
function createApp() {
  const app = express()

  app.use(helmet())
  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin/non-browser tools (curl, Postman, Vite proxy) and configured origins
        if (!origin || env.corsOrigins.includes(origin) || env.corsOrigins.includes('*')) {
          return callback(null, true)
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`))
      },
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    })
  })

  app.use('/api/auth', authRoutes)
  app.use('/api/events', eventRoutes)
  app.use('/api/bookings', bookingRoutes)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

module.exports = { createApp }
