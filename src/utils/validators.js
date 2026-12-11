const mongoose = require('mongoose')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const EVENT_CODE_RE = /^[A-Za-z0-9_-]{2,24}$/

/**
 * Strips invisible ASCII control characters and trims surrounding whitespace.
 * @param {unknown} value
 * @returns {string}
 */
function sanitizeText(value) {
  if (typeof value !== 'string') return ''
  let cleaned = ''
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code >= 32 && code !== 127) {
      cleaned += value[i]
    }
  }
  return cleaned.trim()
}

/**
 * Escapes special regular expression characters in user-supplied search strings
 * to prevent ReDoS or syntax errors in MongoDB regex queries.
 * @param {string} value
 * @returns {string}
 */
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Parses a whole integer from number or strict integer string input.
 * Rejects floats, booleans, arrays, objects, and trailing characters.
 * @param {unknown} value
 * @returns {number | null}
 */
function parseWholeInteger(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? value : null
  }
  if (typeof value === 'string') {
    const trimmed = sanitizeText(value)
    if (!/^-?\d+$/.test(trimmed)) return null
    const parsed = Number(trimmed)
    return Number.isSafeInteger(parsed) ? parsed : null
  }
  return null
}

/**
 * Checks whether a string is a valid 24-character MongoDB ObjectId.
 * @param {unknown} id
 * @returns {boolean}
 */
function isValidObjectId(id) {
  return typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id) && mongoose.Types.ObjectId.isValid(id)
}

/**
 * Validates and normalizes user registration payloads.
 */
function validateRegisterPayload(payload = {}) {
  const errors = {}
  const name = sanitizeText(payload.name)
  const email = sanitizeText(payload.email).toLowerCase()
  const password = typeof payload.password === 'string' ? payload.password : ''

  if (name.length < 2 || name.length > 80) {
    errors.name = 'Full name must be between 2 and 80 characters.'
  }
  if (!EMAIL_RE.test(email)) {
    errors.email = 'Please provide a valid email address.'
  }
  if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters long.'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: { name, email, password },
  }
}

/**
 * Validates and normalizes user login payloads.
 */
function validateLoginPayload(payload = {}) {
  const errors = {}
  const email = sanitizeText(payload.email).toLowerCase()
  const password = typeof payload.password === 'string' ? payload.password : ''

  if (!EMAIL_RE.test(email)) {
    errors.email = 'Please provide a valid email address.'
  }
  if (password.length === 0) {
    errors.password = 'Password is required.'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: { email, password },
  }
}

/**
 * Validates and normalizes event creation or update payloads.
 * @param {Record<string, any>} payload
 * @param {{ partial?: boolean }} [options]
 */
function validateEventPayload(payload = {}, { partial = false } = {}) {
  const errors = {}
  const data = {}
  const has = (field) => Object.prototype.hasOwnProperty.call(payload, field) && payload[field] !== undefined

  if (!partial || has('eventCode')) {
    const eventCode = sanitizeText(payload.eventCode).toUpperCase()
    if (!EVENT_CODE_RE.test(eventCode)) {
      errors.eventCode = 'Event code must be 2-24 characters (letters, numbers, hyphens, or underscores).'
    } else {
      data.eventCode = eventCode
    }
  }

  if (!partial || has('name')) {
    const name = sanitizeText(payload.name)
    if (name.length < 2 || name.length > 120) {
      errors.name = 'Event name must be between 2 and 120 characters.'
    } else {
      data.name = name
    }
  }

  if (!partial || has('venue')) {
    const venue = sanitizeText(payload.venue)
    if (venue.length < 2 || venue.length > 120) {
      errors.venue = 'Venue must be between 2 and 120 characters.'
    } else {
      data.venue = venue
    }
  }

  if (!partial || has('category')) {
    const category = sanitizeText(payload.category).toLowerCase()
    if (category.length < 2 || category.length > 50) {
      errors.category = 'Category must be between 2 and 50 characters.'
    } else {
      data.category = category
    }
  }

  if (!partial || has('dateTime')) {
    const rawDate = payload.dateTime
    const parsedDate = rawDate ? new Date(rawDate) : null
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
      errors.dateTime = 'Provide a valid ISO date and time.'
    } else {
      data.dateTime = parsedDate
    }
  }

  if (!partial || has('ticketPrice')) {
    const rawPrice = payload.ticketPrice
    const price =
      typeof rawPrice === 'number' || (typeof rawPrice === 'string' && rawPrice.trim() !== '')
        ? Number(rawPrice)
        : NaN
    if (!Number.isFinite(price) || price < 0) {
      errors.ticketPrice = 'Ticket price must be a non-negative number.'
    } else {
      data.ticketPrice = Number(price.toFixed(2))
    }
  }

  if (!partial || has('seatsAvailable')) {
    const seats = parseWholeInteger(payload.seatsAvailable)
    if (seats === null || seats < 0) {
      errors.seatsAvailable = 'Seats available must be a whole number of 0 or more.'
    } else {
      data.seatsAvailable = seats
    }
  }

  if (partial && Object.keys(data).length === 0 && Object.keys(errors).length === 0) {
    errors.body = 'Provide at least one event field to update.'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data,
  }
}

/**
 * Validates ticket booking count (whole integer >= 1).
 */
function validateTicketCount(value) {
  const tickets = parseWholeInteger(value)
  if (tickets === null || tickets < 1) {
    return {
      valid: false,
      error: 'Ticket count must be a whole number of at least 1.',
      tickets: null,
    }
  }
  return { valid: true, tickets }
}

/**
 * Validates admin add-seats count (whole integer >= 1).
 */
function validateAddSeats(value) {
  const seats = parseWholeInteger(value)
  if (seats === null || seats < 1) {
    return {
      valid: false,
      error: 'Seats to add must be a whole number of at least 1.',
      seats: null,
    }
  }
  return { valid: true, seats }
}

module.exports = {
  sanitizeText,
  escapeRegex,
  parseWholeInteger,
  isValidObjectId,
  validateRegisterPayload,
  validateLoginPayload,
  validateEventPayload,
  validateTicketCount,
  validateAddSeats,
}
