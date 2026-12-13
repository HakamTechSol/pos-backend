const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { authenticate } = require('../middleware/auth');
const { requireOwnerOrManager, checkRole } = require('../middleware/roleCheck');
const { ROLES } = require('../utils/constants');
const { validate, bookingSchema, updateBookingSchema } = require('../utils/validators');

// Admin is system-wide but has read-only booking access;
// create, update, complete, and cancel belong only to owner/manager.
const requireBookingWrite = checkRole(ROLES.OWNER, ROLES.MANAGER);

router.use(authenticate);

router.get('/', requireOwnerOrManager, bookingController.getAllBookings);
router.get('/upcoming', requireOwnerOrManager, bookingController.getUpcomingBookings);
router.get('/:id', requireOwnerOrManager, bookingController.getBookingById);
router.post('/', requireBookingWrite, validate(bookingSchema), bookingController.createBooking);
router.put('/:id', requireBookingWrite, validate(updateBookingSchema), bookingController.updateBooking);
router.post('/:id/cancel', requireBookingWrite, bookingController.cancelBooking);
router.post('/:id/complete', requireBookingWrite, bookingController.completeBooking);

module.exports = router;
