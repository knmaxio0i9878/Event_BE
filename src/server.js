const env = require('./config/env')
const { connectDB, disconnectDB } = require('./config/db')
const { createApp } = require('./app')

async function startServer() {
  await connectDB(env.mongoUri)
  const app = createApp()

  const server = app.listen(env.port, () => {
    console.log(`StagePass API listening on http://localhost:${env.port}`)
  })

  const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`)
    server.close(async () => {
      await disconnectDB()
      process.exit(0)
    })
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

startServer().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
