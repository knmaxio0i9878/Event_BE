const bookingService = require('../services/bookingService')

async function book(req, res, next) {
  try {
    const booking = await bookingService.bookEventTickets(
      req.params.id,
      req.user.id,
      req.body?.tickets,
    )
    return res.status(201).json({ booking })
  } catch (err) {
    return next(err)
  }
}

async function getMyBookings(req, res, next) {
  try {
    const bookings = await bookingService.getUserBookings(req.user.id)
    return res.status(200).json({ bookings })
  } catch (err) {
    return next(err)
  }
}

async function cancel(req, res, next) {
  try {
    const booking = await bookingService.cancelBooking(req.params.id, req.user.id)
    return res.status(200).json({ booking })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  book,
  getMyBookings,
  cancel,
}
