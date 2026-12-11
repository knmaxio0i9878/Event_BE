const eventService = require('../services/eventService')

async function listUpcoming(_req, res, next) {
  try {
    const events = await eventService.listUpcomingEvents()
    return res.status(200).json({ events })
  } catch (err) {
    return next(err)
  }
}

async function search(req, res, next) {
  try {
    const events = await eventService.searchEvents(req.query)
    return res.status(200).json({ events })
  } catch (err) {
    return next(err)
  }
}

async function create(req, res, next) {
  try {
    const event = await eventService.createEvent(req.body)
    return res.status(201).json({ event })
  } catch (err) {
    return next(err)
  }
}

async function update(req, res, next) {
  try {
    const event = await eventService.updateEvent(req.params.id, req.body)
    return res.status(200).json({ event })
  } catch (err) {
    return next(err)
  }
}

async function remove(req, res, next) {
  try {
    const result = await eventService.deleteEvent(req.params.id)
    return res.status(200).json(result)
  } catch (err) {
    return next(err)
  }
}

async function addSeats(req, res, next) {
  try {
    const event = await eventService.addSeatsToEvent(req.params.id, req.body?.seats)
    return res.status(200).json({ event })
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  listUpcoming,
  search,
  create,
  update,
  remove,
  addSeats,
}
