const request = require('supertest')
const mongoose = require('mongoose')
const { createApp } = require('../../src/app')
const { connectDB, disconnectDB } = require('../../src/config/db')
const User = require('../../src/models/User')
const Event = require('../../src/models/Event')
const Booking = require('../../src/models/Booking')
const { signAccessToken } = require('../../src/utils/jwt')

const TEST_MONGO_URI = 'mongodb://localhost:27017/event_booking_test_bookings'

function offsetIso(daysOffset) {
  return new Date(Date.now() + daysOffset * 86400000).toISOString()
}

describe('Bookings API (/api/events/:id/book & /api/bookings/*)', () => {
  let app
  let maya
  let otherUser
  let mayaToken
  let otherToken

  beforeAll(async () => {
    await connectDB(TEST_MONGO_URI)
    app = createApp()
  })

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Event.deleteMany({}), Booking.deleteMany({})])

    maya = await User.create({
      name: 'Maya Taylor',
      email: 'maya@example.com',
      password: 'Password1!',
      role: 'user',
    })
    otherUser = await User.create({
      name: 'Sam Rivera',
      email: 'sam@example.com',
      password: 'Password1!',
      role: 'user',
    })

    mayaToken = signAccessToken(maya)
    otherToken = signAccessToken(otherUser)
  })

  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await disconnectDB()
  })

  describe('Authentication checks', () => {
    it('rejects unauthenticated booking requests with 401', async () => {
      const fakeId = new mongoose.Types.ObjectId().toString()
      const bookRes = await request(app).post(`/api/events/${fakeId}/book`).send({ tickets: 1 })
      const meRes = await request(app).get('/api/bookings/me')
      const cancelRes = await request(app).post(`/api/bookings/${fakeId}/cancel`)

      expect(bookRes.status).toBe(401)
      expect(meRes.status).toBe(401)
      expect(cancelRes.status).toBe(401)
    })
  })

  describe('POST /api/events/:id/book', () => {
    it('books tickets, computes totalPrice, records status=confirmed, and decreases seatsAvailable', async () => {
      const evt = await Event.create({
        eventCode: 'BKG-1',
        name: 'Symphony Gala',
        venue: 'Sapphire Dome',
        category: 'concert',
        dateTime: offsetIso(10),
        ticketPrice: 75.5,
        seatsAvailable: 10,
      })

      const res = await request(app)
        .post(`/api/events/${evt._id}/book`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ tickets: 2 })

      expect(res.status).toBe(201)
      expect(res.body.booking).toMatchObject({
        tickets: 2,
        totalPrice: 151,
        status: 'confirmed',
      })
      expect(res.body.booking.bookedAt).toBeDefined()
      expect(res.body.booking.event.eventCode).toBe('BKG-1')

      const updatedEvent = await Event.findById(evt._id)
      expect(updatedEvent.seatsAvailable).toBe(8)
    })

    it('rejects non-whole, zero, negative, or excessive ticket counts without changing seats', async () => {
      const evt = await Event.create({
        eventCode: 'BKG-2',
        name: 'Limited Show',
        venue: 'Club Stage',
        category: 'concert',
        dateTime: offsetIso(5),
        ticketPrice: 40,
        seatsAvailable: 3,
      })

      for (const badTickets of [0, -2, 1.5, 'abc', 4, null]) {
        const res = await request(app)
          .post(`/api/events/${evt._id}/book`)
          .set('Authorization', `Bearer ${mayaToken}`)
          .send({ tickets: badTickets })

        expect(res.status).toBe(400)
      }

      const persisted = await Event.findById(evt._id)
      expect(persisted.seatsAvailable).toBe(3)
      expect(await Booking.countDocuments()).toBe(0)
    })

    it('rejects booking a past event with 400 Bad Request', async () => {
      const pastEvent = await Event.create({
        eventCode: 'PAST-9',
        name: 'Already Started Show',
        venue: 'Old Theater',
        category: 'theatre',
        dateTime: offsetIso(-1),
        ticketPrice: 50,
        seatsAvailable: 20,
      })

      const res = await request(app)
        .post(`/api/events/${pastEvent._id}/book`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ tickets: 1 })

      expect(res.status).toBe(400)
      expect(res.body.message).toMatch(/past/i)

      const persisted = await Event.findById(pastEvent._id)
      expect(persisted.seatsAvailable).toBe(20)
    })

    it('prevents overbooking under concurrent requests using atomic updates', async () => {
      const evt = await Event.create({
        eventCode: 'RACE-1',
        name: 'Hot Ticket Finale',
        venue: 'Apex Stadium',
        category: 'sports',
        dateTime: offsetIso(8),
        ticketPrice: 100,
        seatsAvailable: 5,
      })

      const [resA, resB] = await Promise.all([
        request(app)
          .post(`/api/events/${evt._id}/book`)
          .set('Authorization', `Bearer ${mayaToken}`)
          .send({ tickets: 4 }),
        request(app)
          .post(`/api/events/${evt._id}/book`)
          .set('Authorization', `Bearer ${otherToken}`)
          .send({ tickets: 4 }),
      ])

      const statuses = [resA.status, resB.status].sort()
      expect(statuses).toEqual([201, 400])

      const persisted = await Event.findById(evt._id)
      expect(persisted.seatsAvailable).toBe(1)
      expect(await Booking.countDocuments({ event: evt._id })).toBe(1)
    })
  })

  describe('GET /api/bookings/me', () => {
    it('returns only bookings belonging to the authenticated user with populated event', async () => {
      const evt = await Event.create({
        eventCode: 'ME-1',
        name: 'Dev Summit',
        venue: 'Tech Center',
        category: 'conference',
        dateTime: offsetIso(14),
        ticketPrice: 120,
        seatsAvailable: 50,
      })

      await request(app)
        .post(`/api/events/${evt._id}/book`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ tickets: 2 })

      await request(app)
        .post(`/api/events/${evt._id}/book`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ tickets: 3 })

      const mayaRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${mayaToken}`)

      expect(mayaRes.status).toBe(200)
      expect(mayaRes.body.bookings).toHaveLength(1)
      expect(mayaRes.body.bookings[0].tickets).toBe(2)
      expect(mayaRes.body.bookings[0].totalPrice).toBe(240)
      expect(mayaRes.body.bookings[0].event.name).toBe('Dev Summit')
    })
  })

  describe('POST /api/bookings/:id/cancel', () => {
    it('cancels a future booking owned by the user and returns seats to seatsAvailable', async () => {
      const evt = await Event.create({
        eventCode: 'CAN-1',
        name: 'Theatre Premiere',
        venue: 'Royal Lyric',
        category: 'theatre',
        dateTime: offsetIso(6),
        ticketPrice: 60,
        seatsAvailable: 10,
      })

      const bookRes = await request(app)
        .post(`/api/events/${evt._id}/book`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ tickets: 3 })

      const bookingId = bookRes.body.booking._id
      expect((await Event.findById(evt._id)).seatsAvailable).toBe(7)

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${mayaToken}`)

      expect(cancelRes.status).toBe(200)
      expect(cancelRes.body.booking.status).toBe('cancelled')
      expect((await Event.findById(evt._id)).seatsAvailable).toBe(10)

      // Cannot be cancelled twice
      const secondCancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${mayaToken}`)

      expect(secondCancelRes.status).toBe(400)
      expect(secondCancelRes.body.message).toMatch(/already been cancelled/i)
      expect((await Event.findById(evt._id)).seatsAvailable).toBe(10)
    })

    it('forbids cancelling another user booking with 403', async () => {
      const evt = await Event.create({
        eventCode: 'CAN-2',
        name: 'Indie Gig',
        venue: 'Metro Club',
        category: 'concert',
        dateTime: offsetIso(4),
        ticketPrice: 30,
        seatsAvailable: 12,
      })

      const bookRes = await request(app)
        .post(`/api/events/${evt._id}/book`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ tickets: 2 })

      const bookingId = bookRes.body.booking._id

      const hijackRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${otherToken}`)

      expect(hijackRes.status).toBe(403)
      const persistedBooking = await Booking.findById(bookingId)
      expect(persistedBooking.status).toBe('confirmed')
      expect((await Event.findById(evt._id)).seatsAvailable).toBe(10)
    })

    it('rejects cancelling a booking after the event has already started', async () => {
      const evt = await Event.create({
        eventCode: 'CAN-3',
        name: 'Started Event',
        venue: 'City Hall',
        category: 'conference',
        dateTime: offsetIso(-1),
        ticketPrice: 50,
        seatsAvailable: 20,
      })

      const booking = await Booking.create({
        user: maya._id,
        event: evt._id,
        tickets: 2,
        totalPrice: 100,
        status: 'confirmed',
        eventName: evt.name,
        eventCode: evt.eventCode,
        venue: evt.venue,
        category: evt.category,
        eventDateTime: evt.dateTime,
      })

      const cancelRes = await request(app)
        .post(`/api/bookings/${booking._id}/cancel`)
        .set('Authorization', `Bearer ${mayaToken}`)

      expect(cancelRes.status).toBe(400)
      expect(cancelRes.body.message).toMatch(/after the event starts/i)
      expect((await Booking.findById(booking._id)).status).toBe('confirmed')
      expect((await Event.findById(evt._id)).seatsAvailable).toBe(20)
    })

    it('handles concurrent cancel attempts safely without returning seats twice', async () => {
      const evt = await Event.create({
        eventCode: 'CAN-RACE',
        name: 'Race Cancel Event',
        venue: 'Hall Z',
        category: 'concert',
        dateTime: offsetIso(9),
        ticketPrice: 50,
        seatsAvailable: 10,
      })

      const bookRes = await request(app)
        .post(`/api/events/${evt._id}/book`)
        .set('Authorization', `Bearer ${mayaToken}`)
        .send({ tickets: 4 })

      const bookingId = bookRes.body.booking._id

      const [r1, r2] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${mayaToken}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${mayaToken}`),
      ])

      const statuses = [r1.status, r2.status].sort()
      expect(statuses).toEqual([200, 400])
      expect((await Event.findById(evt._id)).seatsAvailable).toBe(10)
    })
  })
})
