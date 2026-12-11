const os = require('os')
const mongoose = require('mongoose')
const env = require('./env')

/**
 * Extracts whether a MongoDB URI explicitly specifies a database path
 * (e.g. mongodb://localhost:27017/stagepass vs bare mongodb://localhost:27017/).
 */
function resolveConnectionOptions(uri) {
  const options = {
    family: 4, // Prefer IPv4 loopback when local mongod listens on 127.0.0.1
    serverSelectionTimeoutMS: 5000,
    // Supply Node's `os` adapter explicitly so MongoDB driver v7 avoids dynamic import() inside Jest VM
    runtimeAdapters: { os },
  }

  try {
    const parsed = new URL(uri)
    const dbPath = parsed.pathname.replace(/^\//, '').trim()
    if (!dbPath) {
      options.dbName = 'stagepass'
    }
  } catch {
    // Let Mongoose handle non-standard SRV/multi-host URI formats directly
  }

  return options
}

/**
 * Connects Mongoose to MongoDB. Reuses existing active connection if present.
 */
async function connectDB(uri = env.mongoUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection
  }
  await mongoose.connect(uri, resolveConnectionOptions(uri))
  return mongoose.connection
}

/**
 * Cleanly closes the active Mongoose connection.
 */
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect()
  }
}

module.exports = {
  connectDB,
  disconnectDB,
  resolveConnectionOptions,
}
