const request = require('supertest')
const mongoose = require('mongoose')
const { createApp } = require('../../src/app')
const { connectDB, disconnectDB } = require('../../src/config/db')
const User = require('../../src/models/User')
const Event = require('../../src/models/Event')
const { signAccessToken } = require('../../src/utils/jwt')

const TEST_MONGO_URI = 'mongodb://localhost:27017/event_booking_test_events'

function futureIso(daysOffset) {
  return new Date(Date.now() + daysOffset * 86400000).toISOString()
}

describe('Events API (/api/events)', () => {
  let app
  let adminToken
  let userToken

  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI)
    app = createApp()
  })

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Event.deleteMany({})])

    const admin = await User.create({
      name: 'Alex Admin',
      email: 'admin@stagepass.dev',
      password: 'AdminPassword1!',
      role: 'admin',
    })
    const user = await User.create({
      name: 'Maya User',
      email: 'maya@example.com',
      password: 'UserPassword1!',
      role: 'user',
    })

    adminToken = signAccessToken(admin)
    userToken = signAccessToken(user)
  })

  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDB()
  })

  describe('Authentication & Admin RBAC', () => {
    it('blocks unauthenticated access to protected event endpoints with 401', async () => {
      const getRes = await request(app).get('/api/events')
      const searchRes = await request(app).get('/api/events/search?name=rock')
      const createRes = await request(app).post('/api/events').send({})

      expect(getRes.status).toBe(401)
      expect(searchRes.status).toBe(401)
      expect(createRes.status).toBe(401)
    })

    it('blocks non-admin users from create, update, delete, and add-seats with 403', async () => {
      const event = await Event.create({
        eventCode: 'CON-100',
        name: 'Jazz Night',
        venue: 'Blue Note',
        category: 'concert',
        dateTime: futureIso(10),
        ticketPrice: 50,
        seatsAvailable: 20,
      })

      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          eventCode: 'NEW-1',
          name: 'Blocked Event',
          venue: 'Nowhere',
          category: 'concert',
          dateTime: futureIso(5),
          ticketPrice: 20,
          seatsAvailable: 10,
        })

      const updateRes = await request(app)
        .put(`/api/events/${event._id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Hacked Name' })

      const deleteRes = await request(app)
        .delete(`/api/events/${event._id}`)
        .set('Authorization', `Bearer ${userToken}`)

      const seatsRes = await request(app)
        .post(`/api/events/${event._id}/add-seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 10 })

      expect(createRes.status).toBe(403)
      expect(updateRes.status).toBe(403)
      expect(deleteRes.status).toBe(403)
      expect(seatsRes.status).toBe(403)
    })
  })

  describe('POST /api/events (Admin)', () => {
    it('creates a new event and normalizes eventCode & category', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'con-2026',
          name: 'Midnight Resonance Symphony',
          venue: 'Sapphire Dome, Downtown',
          category: 'Concert',
          dateTime: futureIso(12),
          ticketPrice: 75,
          seatsAvailable: 42,
        })

      expect(res.status).toBe(201)
      expect(res.body.event).toMatchObject({
        eventCode: 'CON-2026',
        name: 'Midnight Resonance Symphony',
        venue: 'Sapphire Dome, Downtown',
        category: 'concert',
        ticketPrice: 75,
        seatsAvailable: 42,
      })
      expect(res.body.event._id).toBeDefined()
    })

    it('rejects duplicate eventCode with 409 Conflict', async () => {
      await Event.create({
        eventCode: 'CON-2026',
        name: 'Existing Concert',
        venue: 'Arena',
        category: 'concert',
        dateTime: futureIso(5),
        ticketPrice: 50,
        seatsAvailable: 100,
      })

      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'con-2026',
          name: 'Duplicate Concert',
          venue: 'Other Arena',
          category: 'concert',
          dateTime: futureIso(8),
          ticketPrice: 60,
          seatsAvailable: 50,
        })

      expect(res.status).toBe(409)
      expect(res.body.message).toMatch(/already exists/i)
    })

    it('rejects invalid event fields with 400 Bad Request', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'A',
          name: '',
          venue: 'V',
          category: '',
          dateTime: 'not-a-date',
          ticketPrice: -5,
          seatsAvailable: 2.5,
        })

      expect(res.status).toBe(400)
    })
  })

  describe('GET /api/events', () => {
    it('returns all upcoming events sorted chronologically and excludes past events', async () => {
      await Event.create([
        {
          eventCode: 'PAST-01',
          name: 'Past Acoustic Night',
          venue: 'Old Hall',
          category: 'concert',
          dateTime: futureIso(-2),
          ticketPrice: 30,
          seatsAvailable: 15,
        },
        {
          eventCode: 'FUT-20',
          name: 'Later Tech Summit',
          venue: 'Convention Center',
          category: 'conference',
          dateTime: futureIso(20),
          ticketPrice: 120,
          seatsAvailable: 80,
        },
        {
          eventCode: 'FUT-05',
          name: 'Soon Theatre Play',
          venue: 'Royal Theatre',
          category: 'theatre',
          dateTime: futureIso(5),
          ticketPrice: 45,
          seatsAvailable: 30,
        },
      ])

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`)

      expect(res.status).toBe(200)
      expect(res.body.events).toHaveLength(2)
      expect(res.body.events[0].eventCode).toBe('FUT-05')
      expect(res.body.events[1].eventCode).toBe('FUT-20')
    })
  })

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await Event.create([
        {
          eventCode: 'CON-1',
          name: 'Rock Symphony (Live)',
          venue: 'Sapphire Dome',
          category: 'concert',
          dateTime: '2027-06-10T18:00:00.000Z',
          ticketPrice: 80,
          seatsAvailable: 50,
        },
        {
          eventCode: 'DEV-2',
          name: 'Cloud Architecture Conf',
          venue: 'Metro Convention Hub',
          category: 'conference',
          dateTime: '2027-07-15T09:00:00.000Z',
          ticketPrice: 150,
          seatsAvailable: 100,
        },
        {
          eventCode: 'SPR-3',
          name: 'Championship Cup Final',
          venue: 'Apex Stadium',
          category: 'sports',
          dateTime: '2027-08-20T19:00:00.000Z',
          ticketPrice: 40,
          seatsAvailable: 200,
        },
      ])
    })

    it('filters by name, venue, category, date range, and price range', async () => {
      const byName = await request(app)
        .get('/api/events/search?name=Symphony%20(Live)')
        .set('Authorization', `Bearer ${userToken}`)
      expect(byName.status).toBe(200)
      expect(byName.body.events).toHaveLength(1)
      expect(byName.body.events[0].eventCode).toBe('CON-1')

      const byVenueAndCategory = await request(app)
        .get('/api/events/search?venue=convention&category=conference')
        .set('Authorization', `Bearer ${userToken}`)
      expect(byVenueAndCategory.status).toBe(200)
      expect(byVenueAndCategory.body.events).toHaveLength(1)
      expect(byVenueAndCategory.body.events[0].eventCode).toBe('DEV-2')

      const byDateRange = await request(app)
        .get('/api/events/search?startDate=2027-07-01&endDate=2027-07-31')
        .set('Authorization', `Bearer ${userToken}`)
      expect(byDateRange.status).toBe(200)
      expect(byDateRange.body.events).toHaveLength(1)
      expect(byDateRange.body.events[0].eventCode).toBe('DEV-2')

      const byPriceRange = await request(app)
        .get('/api/events/search?minPrice=50&maxPrice=100')
        .set('Authorization', `Bearer ${userToken}`)
      expect(byPriceRange.status).toBe(200)
      expect(byPriceRange.body.events).toHaveLength(1)
      expect(byPriceRange.body.events[0].eventCode).toBe('CON-1')
    })

    it('rejects invalid price or date range parameters with 400', async () => {
      const badPrice = await request(app)
        .get('/api/events/search?minPrice=abc')
        .set('Authorization', `Bearer ${userToken}`)
      expect(badPrice.status).toBe(400)

      const badRange = await request(app)
        .get('/api/events/search?minPrice=200&maxPrice=50')
        .set('Authorization', `Bearer ${userToken}`)
      expect(badRange.status).toBe(400)
    })
  })

  describe('PUT /api/events/:id & DELETE /api/events/:id & add-seats', () => {
    it('allows admin to update an event while rejecting duplicate codes of other events', async () => {
      const evt1 = await Event.create({
        eventCode: 'EVT-1',
        name: 'First Event',
        venue: 'Venue A',
        category: 'concert',
        dateTime: futureIso(10),
        ticketPrice: 50,
        seatsAvailable: 20,
      })
      await Event.create({
        eventCode: 'EVT-2',
        name: 'Second Event',
        venue: 'Venue B',
        category: 'sports',
        dateTime: futureIso(12),
        ticketPrice: 60,
        seatsAvailable: 30,
      })

      // Keeping its own eventCode must succeed
      const okRes = await request(app)
        .put(`/api/events/${evt1._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'EVT-1', name: 'Updated First Event', ticketPrice: 55 })

      expect(okRes.status).toBe(200)
      expect(okRes.body.event.name).toBe('Updated First Event')
      expect(okRes.body.event.ticketPrice).toBe(55)

      // Colliding with another event's eventCode must fail with 409
      const dupRes = await request(app)
        .put(`/api/events/${evt1._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'EVT-2' })

      expect(dupRes.status).toBe(409)
      expect(dupRes.body.message).toMatch(/already exists/i)
    })

    it('allows admin to delete an event and returns 404 when missing', async () => {
      const evt = await Event.create({
        eventCode: 'DEL-1',
        name: 'Delete Me',
        venue: 'Hall',
        category: 'theatre',
        dateTime: futureIso(6),
        ticketPrice: 35,
        seatsAvailable: 10,
      })

      const delRes = await request(app)
        .delete(`/api/events/${evt._id}`)
        .set('Authorization', `Bearer ${adminToken}`)

      expect(delRes.status).toBe(200)
      expect(await Event.findById(evt._id)).toBeNull()

      const missingRes = await request(app)
        .delete(`/api/events/${evt._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
      expect(missingRes.status).toBe(404)

      const invalidIdRes = await request(app)
        .delete('/api/events/not-an-objectid')
        .set('Authorization', `Bearer ${adminToken}`)
      expect(invalidIdRes.status).toBe(400)
    })

    it('atomically adds whole-number seats and rejects invalid seat amounts', async () => {
      const evt = await Event.create({
        eventCode: 'SEAT-1',
        name: 'Capacity Test',
        venue: 'Grand Hall',
        category: 'conference',
        dateTime: futureIso(7),
        ticketPrice: 90,
        seatsAvailable: 10,
      })

      const addRes = await request(app)
        .post(`/api/events/${evt._id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 })

      expect(addRes.status).toBe(200)
      expect(addRes.body.event.seatsAvailable).toBe(60)

      const badRes = await request(app)
        .post(`/api/events/${evt._id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 2.5 })

      expect(badRes.status).toBe(400)
      const persisted = await Event.findById(evt._id)
      expect(persisted.seatsAvailable).toBe(60)
    })
  })
})
