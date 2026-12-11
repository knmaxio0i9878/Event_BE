const env = require('./config/env')
const { connectDB, disconnectDB } = require('./config/db')
const User = require('./models/User')
const Event = require('./models/Event')

function offsetDaysIso(daysFromNow, hour = 19) {
  const date = new Date(Date.now() + daysFromNow * 86400000)
  date.setHours(hour, 30, 0, 0)
  return date
}

async function ensureUser({ name, email, password, role }) {
  const normalizedEmail = String(email).trim().toLowerCase()
  const existing = await User.findOne({ email: normalizedEmail })
  if (existing) {
    return { user: existing, created: false }
  }
  const created = await User.create({ name, email: normalizedEmail, password, role })
  return { user: created, created: true }
}

async function seedDatabase() {
  await connectDB(env.mongoUri)

  const adminResult = await ensureUser({
    name: process.env.ADMIN_NAME || 'Alex Admin',
    email: process.env.ADMIN_EMAIL || 'admin@stagepass.dev',
    password: process.env.ADMIN_PASSWORD || 'Admin@12345',
    role: 'admin',
  })

  const userResult = await ensureUser({
    name: process.env.DEMO_USER_NAME || 'Maya Taylor',
    email: process.env.DEMO_USER_EMAIL || 'maya@example.com',
    password: process.env.DEMO_USER_PASSWORD || 'StrongPassword1!',
    role: 'user',
  })

  const sampleEvents = [
    {
      eventCode: 'CON-2026',
      name: 'Midnight Resonance Symphony',
      venue: 'Sapphire Dome, Downtown',
      category: 'concert',
      dateTime: offsetDaysIso(9, 20),
      ticketPrice: 75,
      seatsAvailable: 42,
    },
    {
      eventCode: 'DEV-404',
      name: 'CloudScale Architecture Summit',
      venue: 'Metro Convention Center',
      category: 'conference',
      dateTime: offsetDaysIso(16, 9),
      ticketPrice: 149,
      seatsAvailable: 18,
    },
    {
      eventCode: 'SPR-880',
      name: 'Championship Finals Night',
      venue: 'Apex National Stadium',
      category: 'sports',
      dateTime: offsetDaysIso(24, 18),
      ticketPrice: 95,
      seatsAvailable: 0,
    },
    {
      eventCode: 'THT-312',
      name: 'The Glass Orchestra Drama',
      venue: 'Royal Lyric Theatre',
      category: 'theatre',
      dateTime: offsetDaysIso(5, 19),
      ticketPrice: 55,
      seatsAvailable: 26,
    },
    {
      eventCode: 'JAZ-510',
      name: 'Blue Horizon Jazz Collective',
      venue: 'Velvet Note Pavilion',
      category: 'concert',
      dateTime: offsetDaysIso(30, 20),
      ticketPrice: 65,
      seatsAvailable: 85,
    },
  ]

  let eventsCreated = 0
  for (const evt of sampleEvents) {
    const existing = await Event.findOne({ eventCode: evt.eventCode })
    if (!existing) {
      await Event.create(evt)
      eventsCreated += 1
    }
  }

  console.log(
    `Seed complete — Admin ${adminResult.created ? 'created' : 'exists'} (${adminResult.user.email}), ` +
      `User ${userResult.created ? 'created' : 'exists'} (${userResult.user.email}), ` +
      `${eventsCreated} sample events inserted.`,
  )
}

if (require.main === module) {
  seedDatabase()
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('Database seed failed:', err)
      await disconnectDB()
      process.exit(1)
    })
}

module.exports = { seedDatabase }
