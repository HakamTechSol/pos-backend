const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/revenue', reportController.getRevenueReport);
router.get('/monthly-summary', reportController.getMonthlySummary);
router.get('/hall-performance', reportController.getHallPerformance);

module.exports = router;
