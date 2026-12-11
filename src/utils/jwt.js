const jwt = require('jsonwebtoken')
const env = require('../config/env')

/**
 * Signs an access JWT containing user identity and role claims.
 */
function signAccessToken(user) {
  const payload = {
    id: String(user._id || user.id),
    role: user.role,
    email: user.email,
    name: user.name,
  }

  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  })
}

/**
 * Verifies an access JWT and returns its decoded payload.
 */
function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret)
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
}
