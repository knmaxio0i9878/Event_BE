const Event = require('../models/Event')
const AppError = require('../utils/AppError')
const {
  escapeRegex,
  isValidObjectId,
  sanitizeText,
  validateAddSeats,
  validateEventPayload,
} = require('../utils/validators')

/**
 * Parses an ISO date or YYYY-MM-DD boundary string for event search filtering.
 */
function parseSearchDate(rawValue, isEndOfDay) {
  const cleaned = sanitizeText(rawValue)
  if (!cleaned) return null

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(cleaned)
  const parsed = isDateOnly
    ? new Date(`${cleaned}T${isEndOfDay ? '23:59:59.999' : '00:00:00.000'}Z`)
    : new Date(cleaned)

  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid ${isEndOfDay ? 'endDate' : 'startDate'} query parameter.`, 400)
  }
  return parsed
}

/**
 * Parses a numeric price filter parameter and validates non-negative bounds.
 */
function parseSearchPrice(rawValue, fieldName) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return null
  }
  const num = Number(rawValue)
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(`Invalid ${fieldName} query parameter.`, 400)
  }
  return num
}

/**
 * Builds a validated MongoDB filter query from 5-criteria search parameters.
 */
function buildEventSearchQuery(filters = {}) {
  const query = {}

  const name = sanitizeText(filters.name)
  if (name) {
    query.name = { $regex: escapeRegex(name), $options: 'i' }
  }

  const venue = sanitizeText(filters.venue)
  if (venue) {
    query.venue = { $regex: escapeRegex(venue), $options: 'i' }
  }

  const category = sanitizeText(filters.category).toLowerCase()
  if (category && category !== 'all') {
    query.category = category
  }

  const startDate = parseSearchDate(filters.startDate, false)
  const endDate = parseSearchDate(filters.endDate, true)
  if (startDate && endDate && startDate > endDate) {
    throw new AppError('startDate cannot be after endDate.', 400)
  }
  if (startDate || endDate) {
    query.dateTime = {}
    if (startDate) query.dateTime.$gte = startDate
    if (endDate) query.dateTime.$lte = endDate
  }

  const minPrice = parseSearchPrice(filters.minPrice, 'minPrice')
  const maxPrice = parseSearchPrice(filters.maxPrice, 'maxPrice')
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    throw new AppError('minPrice cannot be greater than maxPrice.', 400)
  }
  if (minPrice !== null || maxPrice !== null) {
    query.ticketPrice = {}
    if (minPrice !== null) query.ticketPrice.$gte = minPrice
    if (maxPrice !== null) query.ticketPrice.$lte = maxPrice
  }

  return query
}

/**
 * Returns all upcoming events (`dateTime > now`), ordered chronologically.
 */
async function listUpcomingEvents() {
  return Event.find({ dateTime: { $gt: new Date() } }).sort({ dateTime: 1 })
}

/**
 * Searches events across name, venue, category, date range, and price range.
 */
async function searchEvents(filters = {}) {
  const query = buildEventSearchQuery(filters)
  return Event.find(query).sort({ dateTime: 1 })
}

/**
 * Creates a new event while enforcing unique normalized `eventCode`.
 */
async function createEvent(payload) {
  const validation = validateEventPayload(payload, { partial: false })
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid event data.'
    throw new AppError(firstError, 400, validation.errors)
  }

  const existing = await Event.findOne({ eventCode: validation.data.eventCode }).lean()
  if (existing) {
    throw new AppError('Event code already exists.', 409)
  }

  return Event.create(validation.data)
}

/**
 * Updates an existing event's details while enforcing unique `eventCode`.
 */
async function updateEvent(eventId, payload) {
  if (!isValidObjectId(eventId)) {
    throw new AppError('Invalid event identifier.', 400)
  }

  const validation = validateEventPayload(payload, { partial: true })
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0] || 'Invalid event update data.'
    throw new AppError(firstError, 400, validation.errors)
  }

  if (validation.data.eventCode) {
    const duplicate = await Event.findOne({
      _id: { $ne: eventId },
      eventCode: validation.data.eventCode,
    }).lean()
    if (duplicate) {
      throw new AppError('Event code already exists.', 409)
    }
  }

  const updated = await Event.findByIdAndUpdate(
    eventId,
    { $set: validation.data },
    { returnDocument: 'after', runValidators: true },
  )
  if (!updated) {
    throw new AppError('Event not found.', 404)
  }
  return updated
}

/**
 * Deletes an event by ID.
 */
async function deleteEvent(eventId) {
  if (!isValidObjectId(eventId)) {
    throw new AppError('Invalid event identifier.', 400)
  }

  const deleted = await Event.findByIdAndDelete(eventId)
  if (!deleted) {
    throw new AppError('Event not found.', 404)
  }
  return { message: 'Event deleted successfully.', deleted: true }
}

/**
 * Atomically adds a whole number of seats (>= 1) to an event's capacity.
 */
async function addSeatsToEvent(eventId, rawSeats) {
  if (!isValidObjectId(eventId)) {
    throw new AppError('Invalid event identifier.', 400)
  }

  const check = validateAddSeats(rawSeats)
  if (!check.valid) {
    throw new AppError(check.error, 400)
  }

  const updated = await Event.findByIdAndUpdate(
    eventId,
    { $inc: { seatsAvailable: check.seats } },
    { returnDocument: 'after' },
  )
  if (!updated) {
    throw new AppError('Event not found.', 404)
  }
  return updated
}

module.exports = {
  buildEventSearchQuery,
  listUpcomingEvents,
  searchEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  addSeatsToEvent,
}
