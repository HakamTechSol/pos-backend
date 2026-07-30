const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { authenticate } = require('../middleware/auth');
const { requireOwnerOrManager } = require('../middleware/roleCheck');
const { validate, paymentSchema } = require('../utils/validators');

router.use(authenticate);
router.use(requireOwnerOrManager);

router.get('/booking/:bookingId', paymentController.getPaymentsByBooking);
router.get('/history', paymentController.getPaymentHistory);
router.get('/pending', paymentController.getPendingPayments);
router.post('/', validate(paymentSchema), paymentController.addPayment);
router.delete('/:id', paymentController.deletePayment);

module.exports = router;
