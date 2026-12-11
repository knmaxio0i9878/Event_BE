const jwt = require('jsonwebtoken')
const { authenticate, authorizeAdmin } = require('../../src/middleware/auth')
const env = require('../../src/config/env')

function createMockRes() {
  const res = {}
  res.status = jest.fn().mockReturnValue(res)
  res.json = jest.fn().mockReturnValue(res)
  return res
}

describe('Auth Middleware', () => {
  describe('authenticate', () => {
    it('rejects requests without Bearer token with 401', () => {
      const req = { headers: {} }
      const res = createMockRes()
      const next = jest.fn()

      authenticate(req, res, next)

      expect(next).toHaveBeenCalledTimes(1)
      const err = next.mock.calls[0][0]
      expect(err).toBeDefined()
      expect(err.statusCode).toBe(401)
    })

    it('rejects invalid or expired JWT with 401', () => {
      const expiredToken = jwt.sign(
        { id: 'u1', role: 'user' },
        env.jwtSecret,
        { expiresIn: -10 },
      )
      const req = { headers: { authorization: `Bearer ${expiredToken}` } }
      const res = createMockRes()
      const next = jest.fn()

      authenticate(req, res, next)

      const err = next.mock.calls[0][0]
      expect(err).toBeDefined()
      expect(err.statusCode).toBe(401)
    })

    it('attaches decoded user claims to req.user for valid token', () => {
      const token = jwt.sign(
        { id: '507f1f77bcf86cd799439011', role: 'admin', email: 'admin@stagepass.dev', name: 'Alex' },
        env.jwtSecret,
        { expiresIn: '1h' },
      )
      const req = { headers: { authorization: `Bearer ${token}` } }
      const res = createMockRes()
      const next = jest.fn()

      authenticate(req, res, next)

      expect(next).toHaveBeenCalledWith()
      expect(req.user).toMatchObject({
        id: '507f1f77bcf86cd799439011',
        role: 'admin',
        email: 'admin@stagepass.dev',
      })
    })
  })

  describe('authorizeAdmin', () => {
    it('rejects non-admin users with 403 Forbidden', () => {
      const req = { user: { id: 'u1', role: 'user' } }
      const res = createMockRes()
      const next = jest.fn()

      authorizeAdmin(req, res, next)

      const err = next.mock.calls[0][0]
      expect(err).toBeDefined()
      expect(err.statusCode).toBe(403)
    })

    it('allows admin users to proceed', () => {
      const req = { user: { id: 'u1', role: 'admin' } }
      const res = createMockRes()
      const next = jest.fn()

      authorizeAdmin(req, res, next)

      expect(next).toHaveBeenCalledWith()
    })
  })
})
