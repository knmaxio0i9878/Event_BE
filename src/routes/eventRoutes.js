const express = require('express')
const eventController = require('../controllers/eventController')
const bookingController = require('../controllers/bookingController')
const { authenticate, authorizeAdmin } = require('../middleware/auth')

const router = express.Router()

router.use(authenticate)

// Place static `/search` route before `/:id` parameterized routes
router.get('/', eventController.listUpcoming)
router.get('/search', eventController.search)

router.post('/', authorizeAdmin, eventController.create)
router.put('/:id', authorizeAdmin, eventController.update)
router.delete('/:id', authorizeAdmin, eventController.remove)
router.post('/:id/add-seats', authorizeAdmin, eventController.addSeats)

router.post('/:id/book', bookingController.book)

module.exports = router
