const request = require('supertest')
const AppError = require('../../src/utils/AppError')
const { createApp } = require('../../src/app')
const { errorHandler, notFoundHandler } = require('../../src/middleware/errorHandler')

function createMockRes() {
  const res = {}
  res.status = jest.fn().mockReturnValue(res)
  res.json = jest.fn().mockReturnValue(res)
  return res
}

describe('Error Handler & Health Endpoint', () => {
  describe('errorHandler middleware', () => {
    it('formats AppError with operational status and optional field errors', () => {
      const res = createMockRes()
      errorHandler(new AppError('Bad payload', 422, { field: 'invalid' }), {}, res, jest.fn())

      expect(res.status).toHaveBeenCalledWith(422)
      expect(res.json).toHaveBeenCalledWith({
        message: 'Bad payload',
        errors: { field: 'invalid' },
      })
    })

    it('handles malformed JSON SyntaxError as 400', () => {
      const res = createMockRes()
      const err = new SyntaxError('Unexpected token')
      err.status = 400
      err.body = '{bad'

      errorHandler(err, {}, res, jest.fn())
      expect(res.status).toHaveBeenCalledWith(400)
      expect(res.json).toHaveBeenCalledWith({ message: 'Malformed JSON request body.' })
    })

    it('handles MongoDB duplicate key 11000 errors cleanly as 409', () => {
      const res1 = createMockRes()
      errorHandler({ code: 11000, keyPattern: { eventCode: 1 } }, {}, res1, jest.fn())
      expect(res1.status).toHaveBeenCalledWith(409)
      expect(res1.json).toHaveBeenCalledWith({ message: 'Event code already exists.' })

      const res2 = createMockRes()
      errorHandler({ code: 11000, keyPattern: { email: 1 } }, {}, res2, jest.fn())
      expect(res2.status).toHaveBeenCalledWith(409)
      expect(res2.json).toHaveBeenCalledWith({
        message: 'An account with this email already exists.',
      })
    })

    it('handles Mongoose ValidationError, CastError, and generic 500 errors', () => {
      const resVal = createMockRes()
      errorHandler(
        {
          name: 'ValidationError',
          errors: { name: { message: 'Name is required' } },
        },
        {},
        resVal,
        jest.fn(),
      )
      expect(resVal.status).toHaveBeenCalledWith(400)

      const resCast = createMockRes()
      errorHandler({ name: 'CastError', path: 'id' }, {}, resCast, jest.fn())
      expect(resCast.status).toHaveBeenCalledWith(400)

      const res500 = createMockRes()
      errorHandler(new Error('Unexpected crash'), {}, res500, jest.fn())
      expect(res500.status).toHaveBeenCalledWith(500)
    })

    it('forwards undefined routes from notFoundHandler as 404 AppError', () => {
      const next = jest.fn()
      notFoundHandler({ method: 'GET', originalUrl: '/api/unknown' }, {}, next)

      const err = next.mock.calls[0][0]
      expect(err).toBeInstanceOf(AppError)
      expect(err.statusCode).toBe(404)
    })
  })

  describe('Express app /api/health & 404 integration', () => {
    it('returns health status and 404 JSON for unknown routes', async () => {
      const app = createApp()

      const healthRes = await request(app).get('/api/health')
      expect(healthRes.status).toBe(200)
      expect(healthRes.body.status).toBe('ok')

      const missingRes = await request(app).get('/api/does-not-exist')
      expect(missingRes.status).toBe(404)
      expect(missingRes.body.message).toMatch(/Route not found/i)
    })
  })
})
