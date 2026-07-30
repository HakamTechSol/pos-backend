const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { authenticate } = require('../middleware/auth');
const { requireOwnerOrManager } = require('../middleware/roleCheck');
const { validate, bookingSchema, updateBookingSchema } = require('../utils/validators');

router.use(authenticate);

router.get('/', requireOwnerOrManager, bookingController.getAllBookings);
router.get('/upcoming', requireOwnerOrManager, bookingController.getUpcomingBookings);
router.get('/:id', requireOwnerOrManager, bookingController.getBookingById);
router.post('/', requireOwnerOrManager, validate(bookingSchema), bookingController.createBooking);
router.put('/:id', requireOwnerOrManager, validate(updateBookingSchema), bookingController.updateBooking);
router.delete('/:id', requireOwnerOrManager, bookingController.cancelBooking);
router.post('/:id/confirm', requireOwnerOrManager, bookingController.confirmBooking);
router.post('/:id/complete', requireOwnerOrManager, bookingController.completeBooking);

module.exports = router;
