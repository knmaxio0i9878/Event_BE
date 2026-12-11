const request = require('supertest')
const mongoose = require('mongoose')
const jwt = require('jsonwebtoken')
const { createApp } = require('../../src/app')
const { connectDB, disconnectDB } = require('../../src/config/db')
const User = require('../../src/models/User')
const env = require('../../src/config/env')

const TEST_MONGO_URI = 'mongodb://localhost:27017/event_booking_test_auth'

describe('Auth API (/api/auth)', () => {
  let app

  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI)
    app = createApp()
  })

  beforeEach(async () => {
    await User.deleteMany({})
  })

  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDB()
  })

  describe('POST /api/auth/register', () => {
    it('registers a user, hashes password, returns JWT, and enforces role=user', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Maya Taylor',
          email: 'Maya@Example.com',
          password: 'StrongPassword1!',
          role: 'admin', // Attempted privilege escalation must be ignored
        })

      expect(res.status).toBe(201)
      expect(res.body.token).toBeTruthy()
      expect(res.body.user).toMatchObject({
        name: 'Maya Taylor',
        email: 'maya@example.com',
        role: 'user',
      })
      expect(res.body.user._id).toBeDefined()
      expect(res.body.user.password).toBeUndefined()

      const decoded = jwt.verify(res.body.token, env.jwtSecret)
      expect(decoded.role).toBe('user')
      expect(decoded.exp).toBeGreaterThan(Math.floor(Date.now() / 1000))

      const savedUser = await User.findOne({ email: 'maya@example.com' }).select('+password')
      expect(savedUser).not.toBeNull()
      expect(savedUser.password).not.toBe('StrongPassword1!')
    })

    it('rejects duplicate email registration with 409 Conflict', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Maya Taylor',
        email: 'maya@example.com',
        password: 'StrongPassword1!',
      })

      const res = await request(app).post('/api/auth/register').send({
        name: 'Maya Duplicate',
        email: 'MAYA@example.com',
        password: 'StrongPassword1!',
      })

      expect(res.status).toBe(409)
      expect(res.body.message).toMatch(/already exists/i)
    })

    it('rejects invalid payload with 400 Bad Request', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'A',
        email: 'bad-email',
        password: '123',
      })

      expect(res.status).toBe(400)
      expect(res.body.message).toBeDefined()
    })
  })

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Maya Taylor',
        email: 'maya@example.com',
        password: 'StrongPassword1!',
      })
    })

    it('logs in valid user and returns JWT + sanitized user', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'MAYA@example.com',
        password: 'StrongPassword1!',
      })

      expect(res.status).toBe(200)
      expect(res.body.token).toBeTruthy()
      expect(res.body.user).toMatchObject({
        name: 'Maya Taylor',
        email: 'maya@example.com',
        role: 'user',
      })
      expect(res.body.user.password).toBeUndefined()
    })

    it('rejects incorrect password with 401 Unauthorized', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'maya@example.com',
        password: 'WrongPassword!',
      })

      expect(res.status).toBe(401)
      expect(res.body.message).toMatch(/invalid/i)
    })

    it('rejects unknown email with 401 Unauthorized', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'unknown@example.com',
        password: 'StrongPassword1!',
      })

      expect(res.status).toBe(401)
    })
  })
})
