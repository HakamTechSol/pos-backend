const express = require('express');
const router = express.Router();
const settingsController = require('../controllers/settingsController');
const { authenticate } = require('../middleware/auth');
const { requireOwner } = require('../middleware/roleCheck');

router.get('/', authenticate, settingsController.getAll);
router.put('/', authenticate, requireOwner, settingsController.update);

module.exports = router;
