const User = require('../models/User')
const AppError = require('../utils/AppError')
const { signAccessToken } = require('../utils/jwt')
const { validateLoginPayload, validateRegisterPayload } = require('../utils/validators')

/**
 * Formats user profile consistently for auth responses without sensitive fields.
 */
function toSafeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  }
}

/**
 * Registers a standard user account (`role: 'user'` enforced server-side)
 * and issues a signed JWT.
 */
async function registerUser(payload) {
  const validation = validateRegisterPayload(payload)
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid registration details.'
    throw new AppError(firstError, 400, validation.errors)
  }

  const { name, email, password } = validation.data
  const existing = await User.findOne({ email }).lean()
  if (existing) {
    throw new AppError('An account with this email already exists.', 409)
  }

  // Security: never allow client payloads to elevate role on public registration
  const user = await User.create({
    name,
    email,
    password,
    role: 'user',
  })

  const token = signAccessToken(user)
  return {
    token,
    user: toSafeUser(user),
  }
}

/**
 * Authenticates an existing user by email and password and issues a signed JWT.
 */
async function loginUser(payload) {
  const validation = validateLoginPayload(payload)
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid login credentials.'
    throw new AppError(firstError, 400, validation.errors)
  }

  const { email, password } = validation.data
  const user = await User.findOne({ email }).select('+password')
  if (!user) {
    throw new AppError('Invalid email or password.', 401)
  }

  const isMatch = await user.comparePassword(password)
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401)
  }

  const token = signAccessToken(user)
  return {
    token,
    user: toSafeUser(user),
  }
}

module.exports = {
  registerUser,
  loginUser,
  toSafeUser,
}
