# StagePass — Event Ticket Booking System (Backend)

A robust, security-focused **Node.js + Express + MongoDB** REST API powering the **StagePass** Event Ticket Booking System (`Event_FE`), built using **Test-Driven Development (Red-Green-Refactor)** and clean SOLID layering.

---

## Key Features & Business Rules

- **Authentication & Role-Based Access Control (JWT + bcryptjs):**
  - `POST /api/auth/register` always assigns `role: "user"` on the server (ignoring client-supplied role fields) and hashes passwords with `bcryptjs`.
  - `POST /api/auth/login` verifies credentials and returns a signed JWT (`id`, `role`, `email`, `name`, `exp`) along with sanitized user metadata.
  - Protected routes enforce `authenticate` (`401` on missing/invalid/expired tokens), while Admin routes enforce `authorizeAdmin` (`403` for non-admin users).
- **Events Management & 5-Criteria Search:**
  - `GET /api/events` returns upcoming events (`dateTime > now`) sorted chronologically.
  - `GET /api/events/search` supports optional filters: `name`, `venue` (ReDoS-safe regex escaping), `category`, date range (`startDate`, `endDate`), and price range (`minPrice`, `maxPrice`).
  - Admin-only `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, and atomic `POST /api/events/:id/add-seats`.
  - Enforces unique uppercase `eventCode` (`409 Conflict` on duplicates).
- **Race-Safe Ticket Bookings & Cancellations:**
  - `POST /api/events/:id/book` enforces whole integer ticket counts `>= 1`, blocks past events, calculates `totalPrice = ticketPrice * tickets`, and uses atomic MongoDB `findOneAndUpdate` (`seatsAvailable >= tickets` + `$inc`) to prevent concurrent overbooking.
  - `GET /api/bookings/me` returns only the logged-in user's bookings with populated `event` details.
  - `POST /api/bookings/:id/cancel` verifies booking ownership (`403` otherwise), blocks cancelling twice (`400`) or after the event starts (`400`), and atomically transitions status to `"cancelled"` before restoring seats to `seatsAvailable`.

---

## Project Architecture (SOLID & Modular)

```text
src/
├── config/
│   ├── env.js               # Environment configuration loader (.env)
│   └── db.js                # MongoDB connection & graceful disconnect helper
├── models/
│   ├── User.js              # User schema (unique email, bcrypt pre-save hook)
│   ├── Event.js             # Event schema (unique eventCode, integer seatsAvailable)
│   └── Booking.js           # Booking schema (user/event refs + snapshot fields)
├── middleware/
│   ├── auth.js              # authenticate & authorizeAdmin middleware
│   └── errorHandler.js      # Centralized AppError, Mongoose, and JSON error handling
├── services/
│   ├── authService.js       # Registration & login business logic
│   ├── eventService.js      # Upcoming list, 5-criteria search builder, CRUD, add-seats
│   └── bookingService.js    # Atomic ticket booking, user history, atomic cancellation
├── controllers/             # Thin HTTP request/response adapters
├── routes/                  # Express routers (/api/auth, /api/events, /api/bookings)
├── utils/
│   ├── AppError.js          # Operational HTTP error class
│   ├── jwt.js               # JWT signing & verification helpers
│   └── validators.js        # Input sanitization, ReDoS escaping, payload validation
├── app.js                   # Express app factory (Helmet, CORS, JSON, routes)
├── server.js                # Entry point connecting MongoDB & HTTP server
└── seed.js                  # Idempotent seeder (admin, demo user, sample events)
tests/
├── unit/                    # Validators, auth middleware, and error handler unit tests
└── integration/             # Supertest + live MongoDB tests for auth, events, bookings
```

---

## API Endpoints Summary

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server & MongoDB connection health check |
| `POST` | `/api/auth/register` | Public | Register user account (`role: "user"`) |
| `POST` | `/api/auth/login` | Public | Authenticate user & issue JWT |
| `GET` | `/api/events` | Protected | List all upcoming events |
| `GET` | `/api/events/search` | Protected | Search by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice` |
| `POST` | `/api/events` | Admin | Create event (rejects duplicate `eventCode` with `409`) |
| `PUT` | `/api/events/:id` | Admin | Update event details |
| `DELETE` | `/api/events/:id` | Admin | Delete event |
| `POST` | `/api/events/:id/add-seats` | Admin | Atomically add whole-number seats (`{ "seats": 50 }`) |
| `POST` | `/api/events/:id/book` | Protected | Atomically book tickets (`{ "tickets": 2 }`) |
| `GET` | `/api/bookings/me` | Protected | List logged-in user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Protected | Cancel own future confirmed booking & restore seats |

---

## Local Setup & Running Instructions

### Prerequisites
- **Node.js** `v20+` (verified on `v22.23.5`)
- **npm** `v10+`
- **MongoDB** running locally at `mongodb://localhost:27017/`

### 1. Backend Setup (`Event_BE`)

```bash
# Install dependencies
npm install

# Configure environment variables (edit .env if needed)
cp .env.example .env

# Seed initial Admin, demo User, and sample upcoming events
npm run seed

# Start backend API server (http://localhost:5000)
npm run dev
```

Default `.env` connection:
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/stagepass
CORS_ORIGIN=http://localhost:5173
```

### 2. Seeded Accounts (for Testing with `Event_FE`)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@stagepass.dev` | `Admin@12345` |
| **User** | `maya@example.com` | `StrongPassword1!` |

### 3. Running with Frontend (`Event_FE`)

In `../Event_FE`:
```bash
npm install
npm run dev
```
`Event_FE` runs on `http://localhost:5173` and proxies all `/api/*` requests directly to `http://localhost:5000` via `vite.config.js`.

### 4. Running Tests & Coverage

```bash
# Run all unit & MongoDB integration tests
npm test

# Run tests with coverage summary
npm run test:coverage
```

See [TEST_REPORT.md](TEST_REPORT.md) for the complete breakdown of all 51 tests across 6 suites.

---

## My AI Usage

### AI Tools Used
- **Antigravity AI (Google Gemini):** Used as an engineering pair programmer for the backend TDD implementation, MongoDB schema/index design, and integration testing.

### How I Used AI
- **Contract Alignment & Architecture:** Cross-checked the PDF requirements against `Event_FE/API_CONTRACT.md` and `Event_FE/src/api/*` to structure a clean SOLID layered Express architecture (`routes`, `controllers`, `services`, `models`, `middleware`, `utils`).
- **Test-Driven Development (Red-Green-Refactor):** Wrote failing Jest + Supertest specifications (`test(red):` commits) for input validation, JWT/RBAC middleware, authentication, event search/CRUD, atomic ticket booking, concurrency protection, and cancellation eligibility before implementing services and controllers (`feat(green):` commits).
- **Concurrency & Compatibility Diagnostics:** Diagnosed why Mongoose/MongoDB driver v7 failed inside Jest's VM sandbox (`resolveRuntimeAdapters` dynamic `import('os')`) and resolved it cleanly by passing `runtimeAdapters: { os }` in `src/config/db.js`. Also refactored deprecated Mongoose `new: true` options to `returnDocument: 'after'`.
- **Verification:** Verified real MongoDB persistence (`mongodb://localhost:27017/stagepass`), ran `npm run seed`, executed all 51 tests with coverage, and ran a live HTTP smoke test against `src/server.js`.

### Reflection on Workflow Impact
Pair-programming with AI kept the codebase aligned with `Event_FE` while strictly following Red-Green-Refactor TDD. Having AI help trace the subtle Jest VM + MongoDB driver v7 handshake failure saved significant debugging time, and writing concurrency tests for simultaneous ticket bookings and cancellations verified atomic MongoDB behavior directly against a live database.
