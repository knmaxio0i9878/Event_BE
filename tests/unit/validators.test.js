const {
  sanitizeText,
  escapeRegex,
  parseWholeInteger,
  validateRegisterPayload,
  validateLoginPayload,
  validateEventPayload,
  validateTicketCount,
  validateAddSeats,
  isValidObjectId,
} = require('../../src/utils/validators')

describe('Validators & Security Helpers', () => {
  describe('sanitizeText', () => {
    it('strips invisible ASCII control characters and trims whitespace', () => {
      expect(sanitizeText('  Hello\u0000 World\u001F\u007F  ')).toBe('Hello World')
    })

    it('returns empty string for non-string values', () => {
      expect(sanitizeText(null)).toBe('')
      expect(sanitizeText(undefined)).toBe('')
      expect(sanitizeText(123)).toBe('')
    })
  })

  describe('escapeRegex', () => {
    it('escapes regex metacharacters safely', () => {
      expect(escapeRegex('Rock (Live) [2026]+$')).toBe('Rock \\(Live\\) \\[2026\\]\\+\\$')
    })
  })

  describe('parseWholeInteger', () => {
    it('parses valid integer numbers and clean integer strings', () => {
      expect(parseWholeInteger(5)).toBe(5)
      expect(parseWholeInteger(0)).toBe(0)
      expect(parseWholeInteger('50')).toBe(50)
    })

    it('rejects decimals, booleans, objects, and non-numeric strings', () => {
      expect(parseWholeInteger(2.5)).toBeNull()
      expect(parseWholeInteger('2.5')).toBeNull()
      expect(parseWholeInteger('10abc')).toBeNull()
      expect(parseWholeInteger(true)).toBeNull()
      expect(parseWholeInteger('')).toBeNull()
      expect(parseWholeInteger(null)).toBeNull()
    })
  })

  describe('validateRegisterPayload', () => {
    it('accepts valid registration data', () => {
      const result = validateRegisterPayload({
        name: 'Maya Taylor',
        email: 'MAYA@Example.com',
        password: 'StrongPassword1!',
      })
      expect(result.valid).toBe(true)
      expect(result.data).toEqual({
        name: 'Maya Taylor',
        email: 'maya@example.com',
        password: 'StrongPassword1!',
      })
    })

    it('rejects short names, invalid emails, and weak/short passwords', () => {
      const result = validateRegisterPayload({
        name: 'A',
        email: 'not-an-email',
        password: '123',
      })
      expect(result.valid).toBe(false)
      expect(result.errors.name).toBeDefined()
      expect(result.errors.email).toBeDefined()
      expect(result.errors.password).toBeDefined()
    })
  })

  describe('validateLoginPayload', () => {
    it('validates login email and password presence', () => {
      expect(validateLoginPayload({ email: 'maya@example.com', password: 'secret' }).valid).toBe(true)
      expect(validateLoginPayload({ email: 'bad', password: '' }).valid).toBe(false)
    })
  })

  describe('validateEventPayload', () => {
    const validEvent = {
      eventCode: 'con-2026',
      name: 'Midnight Resonance Symphony',
      venue: 'Sapphire Dome',
      category: 'Concert',
      dateTime: '2027-06-15T19:30:00.000Z',
      ticketPrice: 75,
      seatsAvailable: 42,
    }

    it('normalizes valid event payload fields', () => {
      const result = validateEventPayload(validEvent)
      expect(result.valid).toBe(true)
      expect(result.data.eventCode).toBe('CON-2026')
      expect(result.data.category).toBe('concert')
      expect(result.data.ticketPrice).toBe(75)
      expect(result.data.seatsAvailable).toBe(42)
      expect(result.data.dateTime).toBeInstanceOf(Date)
    })

    it('rejects fractional seats, negative prices, and invalid event codes', () => {
      const result = validateEventPayload({
        ...validEvent,
        eventCode: 'X',
        ticketPrice: -10,
        seatsAvailable: 5.5,
      })
      expect(result.valid).toBe(false)
      expect(result.errors.eventCode).toBeDefined()
      expect(result.errors.ticketPrice).toBeDefined()
      expect(result.errors.seatsAvailable).toBeDefined()
    })

    it('supports partial validation when updating selected fields', () => {
      const result = validateEventPayload({ ticketPrice: 99.5 }, { partial: true })
      expect(result.valid).toBe(true)
      expect(result.data).toEqual({ ticketPrice: 99.5 })
    })
  })

  describe('validateTicketCount & validateAddSeats', () => {
    it('accepts whole numbers >= 1 and rejects 0, negatives, and decimals', () => {
      expect(validateTicketCount(2)).toEqual({ valid: true, tickets: 2 })
      expect(validateTicketCount(0).valid).toBe(false)
      expect(validateTicketCount(-1).valid).toBe(false)
      expect(validateTicketCount(1.5).valid).toBe(false)
      expect(validateAddSeats(50)).toEqual({ valid: true, seats: 50 })
      expect(validateAddSeats(0).valid).toBe(false)
      expect(validateAddSeats(12.2).valid).toBe(false)
    })
  })

  describe('isValidObjectId', () => {
    it('recognizes valid 24-hex ObjectId strings', () => {
      expect(isValidObjectId('507f1f77bcf86cd799439011')).toBe(true)
      expect(isValidObjectId('not-an-id')).toBe(false)
    })
  })
})
