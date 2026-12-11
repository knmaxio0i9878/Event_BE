const express = require('express')
const bookingController = require('../controllers/bookingController')
const { authenticate } = require('../middleware/auth')

const router = express.Router()

router.use(authenticate)

router.get('/me', bookingController.getMyBookings)
router.post('/:id/cancel', bookingController.cancel)

module.exports = router
