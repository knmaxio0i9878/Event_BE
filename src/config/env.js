const path = require('path')
const dotenv = require('dotenv')

// Load .env from project root without overriding explicit runtime env vars
dotenv.config({ path: path.resolve(process.cwd(), '.env'), quiet: true })

const rawCorsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173'

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/stagepass',
  jwtSecret:
    process.env.JWT_SECRET || 'stagepass_fallback_dev_secret_change_in_production_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  corsOrigins: rawCorsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  bcryptSaltRounds: process.env.NODE_ENV === 'test' ? 6 : 10,
}

module.exports = env
