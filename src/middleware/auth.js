const AppError = require('../utils/AppError')
const { verifyAccessToken } = require('../utils/jwt')

/**
 * Verifies the Bearer JWT on protected routes and attaches `req.user`.
 */
function authenticate(req, _res, next) {
  const authHeader = req.headers?.authorization || ''
  if (!authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication required. Provide a valid Bearer token.', 401))
  }

  const token = authHeader.slice(7).trim()
  if (!token) {
    return next(new AppError('Authentication token is missing.', 401))
  }

  try {
    const decoded = verifyAccessToken(token)
    req.user = {
      id: String(decoded.id || decoded.sub || ''),
      role: String(decoded.role || 'user').toLowerCase(),
      email: decoded.email || '',
      name: decoded.name || '',
    }

    if (!req.user.id) {
      return next(new AppError('Invalid token payload.', 401))
    }

    return next()
  } catch (err) {
    const message =
      err?.name === 'TokenExpiredError'
        ? 'Your session has expired. Please sign in again.'
        : 'Invalid authentication token.'
    return next(new AppError(message, 401))
  }
}

/**
 * Restricts route access to users with the `admin` role.
 */
function authorizeAdmin(req, _res, next) {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401))
  }
  if (req.user.role !== 'admin') {
    return next(new AppError('Admin privileges are required to perform this action.', 403))
  }
  return next()
}

module.exports = {
  authenticate,
  authorizeAdmin,
}
