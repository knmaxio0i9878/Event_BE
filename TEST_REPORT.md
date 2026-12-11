# Backend Test Report

Generated using **Jest v30.5.2** and **Supertest v7.3.2** against a live local **MongoDB** instance (`mongodb://localhost:27017/`).

## Summary

- **Test Runner:** `npm run test:coverage` (`jest --coverage --runInBand`)
- **Test Suites:** `6 passed (6)`
- **Total Tests:** `51 passed (51)`
- **Runtime Smoke Test:** `node src/server.js` connected to `mongodb://localhost:27017/stagepass` (`GET /api/health` -> `database: "connected"`, `POST /api/auth/login`, `GET /api/events`, `GET /api/events/search`)

## Test Suites Breakdown

| Test File | Scope & Verified Behaviors | Tests | Status |
| :--- | :--- | :---: | :---: |
| `tests/unit/validators.test.js` | Input sanitization (`sanitizeText`), ReDoS escaping (`escapeRegex`), whole-integer parsing, auth/event/ticket/seat payload validators, ObjectId validation | 13 | Passed |
| `tests/unit/authMiddleware.test.js` | JWT Bearer extraction, expired/invalid token `401` rejection, `req.user` attachment, `authorizeAdmin` `403` enforcement | 5 | Passed |
| `tests/unit/errorHandler.test.js` | `AppError` formatting, malformed JSON `400`, MongoDB duplicate key `11000` `409`, `ValidationError`/`CastError` `400`, `notFoundHandler` `404`, `/api/health` `200` | 6 | Passed |
| `tests/integration/auth.test.js` | `POST /api/auth/register` (password hashing, `role: "user"` enforcement against escalation, `409` duplicate email, `400` validation), `POST /api/auth/login` | 6 | Passed |
| `tests/integration/events.test.js` | Auth/RBAC guards (`401`/`403`), event creation, `409` unique `eventCode`, upcoming-only `GET /api/events`, 5-criteria `GET /api/events/search`, `PUT`/`DELETE`, atomic `add-seats` | 11 | Passed |
| `tests/integration/bookings.test.js` | Atomic ticket booking, whole-number/capacity/past-event validation, concurrent overbooking prevention, `GET /api/bookings/me`, owner-only cancellation, double-cancel & past-event cancel blocks, concurrent cancel protection | 10 | Passed |

## Coverage Overview (`jest --coverage --runInBand`)

- **All files:** `93.58%` Statements · `76.66%` Branches · `98.21%` Functions · `93.66%` Lines
- **Module Highlights:**
  - `src/app.js`: `96.00%` lines
  - `src/utils/validators.js`: `98.90%` lines
  - `src/utils/jwt.js`: `100.00%` lines
  - `src/utils/AppError.js`: `100.00%` lines
  - `src/middleware/errorHandler.js`: `95.23%` lines
  - `src/services/authService.js`: `93.33%` lines
  - `src/services/eventService.js`: `90.47%` lines
  - `src/services/bookingService.js`: `87.23%` lines
  - `src/controllers/*` & `src/routes/*`: `96.00%` – `100.00%` lines
