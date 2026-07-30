const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { authenticate } = require('../middleware/auth');
const { requireOwnerOrManager } = require('../middleware/roleCheck');

router.use(authenticate);
router.use(requireOwnerOrManager);

router.get('/stats', dashboardController.getStats);
router.get('/revenue', dashboardController.getRevenue);
router.get('/bookings/trend', dashboardController.getBookingTrends);
router.get('/monthly-stats', dashboardController.getMonthlyStats);
router.get('/recent-bookings', dashboardController.getRecentBookings);

module.exports = router;
