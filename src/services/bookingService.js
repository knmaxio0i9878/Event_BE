const Booking = require('../models/Booking')
const Event = require('../models/Event')
const AppError = require('../utils/AppError')
const { isValidObjectId, validateTicketCount } = require('../utils/validators')

/**
 * Atomically books tickets for an upcoming event and records a confirmed booking.
 * Uses conditional MongoDB `$gte` + `$inc` to prevent overbooking under concurrent requests.
 */
async function bookEventTickets(eventId, userId, rawTickets) {
  if (!isValidObjectId(eventId)) {
    throw new AppError('Invalid event identifier.', 400)
  }

  const check = validateTicketCount(rawTickets)
  if (!check.valid) {
    throw new AppError(check.error, 400)
  }

  const ticketCount = check.tickets
  const now = new Date()

  // Atomic check-and-decrement prevents concurrent overbooking without requiring replica sets
  const updatedEvent = await Event.findOneAndUpdate(
    {
      _id: eventId,
      dateTime: { $gt: now },
      seatsAvailable: { $gte: ticketCount },
    },
    { $inc: { seatsAvailable: -ticketCount } },
    { returnDocument: 'after' },
  )

  if (!updatedEvent) {
    const existing = await Event.findById(eventId).lean()
    if (!existing) {
      throw new AppError('Event not found.', 404)
    }
    if (new Date(existing.dateTime) <= now) {
      throw new AppError('Past events cannot be booked.', 400)
    }
    throw new AppError(`Only ${existing.seatsAvailable} seats available.`, 400)
  }

  const totalPrice = Number((updatedEvent.ticketPrice * ticketCount).toFixed(2))

  let booking
  try {
    booking = await Booking.create({
      user: userId,
      event: updatedEvent._id,
      tickets: ticketCount,
      totalPrice,
      bookedAt: now,
      status: 'confirmed',
      eventName: updatedEvent.name,
      eventCode: updatedEvent.eventCode,
      venue: updatedEvent.venue,
      category: updatedEvent.category,
      eventDateTime: updatedEvent.dateTime,
    })
  } catch (err) {
    // Compensate seat decrement if persisting the booking document fails unexpectedly
    await Event.findByIdAndUpdate(updatedEvent._id, { $inc: { seatsAvailable: ticketCount } })
    throw err
  }

  await booking.populate('event')
  return booking
}

/**
 * Returns all bookings belonging to the authenticated user, newest first.
 */
async function getUserBookings(userId) {
  return Booking.find({ user: userId })
    .populate('event')
    .sort({ bookedAt: -1, createdAt: -1 })
}

/**
 * Cancels an eligible future confirmed booking owned by the requesting user
 * and atomically returns its tickets to the event's available seats.
 */
async function cancelBooking(bookingId, userId) {
  if (!isValidObjectId(bookingId)) {
    throw new AppError('Invalid booking identifier.', 400)
  }

  const booking = await Booking.findById(bookingId).populate('event')
  if (!booking) {
    throw new AppError('Booking not found.', 404)
  }

  if (String(booking.user) !== String(userId)) {
    throw new AppError('You can only cancel your own booking.', 403)
  }

  if (booking.status === 'cancelled') {
    throw new AppError('This booking has already been cancelled.', 400)
  }

  const eventStart = booking.event?.dateTime || booking.eventDateTime
  if (!eventStart || new Date(eventStart) <= new Date()) {
    throw new AppError('Bookings cannot be cancelled after the event starts.', 400)
  }

  // Atomic state flip guarantees concurrent cancel calls cannot refund seats twice
  const updatedBooking = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      user: userId,
      status: 'confirmed',
    },
    { $set: { status: 'cancelled' } },
    { returnDocument: 'after' },
  ).populate('event')

  if (!updatedBooking) {
    throw new AppError('This booking has already been cancelled.', 400)
  }

  const eventId = booking.event?._id || booking.event
  if (eventId) {
    await Event.findByIdAndUpdate(eventId, { $inc: { seatsAvailable: booking.tickets } })
  }

  return updatedBooking
}

module.exports = {
  bookEventTickets,
  getUserBookings,
  cancelBooking,
}
