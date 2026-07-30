const express = require('express');
const router = express.Router();
const hallController = require('../controllers/hallController');
const { authenticate } = require('../middleware/auth');
const { requireOwner, requireOwnerOrManager } = require('../middleware/roleCheck');
const { validate, hallSchema } = require('../utils/validators');

router.use(authenticate);

router.get('/', requireOwnerOrManager, hallController.getAllHalls);
router.get('/:id', requireOwnerOrManager, hallController.getHallById);
router.get('/:id/availability', requireOwnerOrManager, hallController.checkAvailability);
router.get('/:id/stats', requireOwnerOrManager, hallController.getHallStats);
router.post('/', requireOwner, validate(hallSchema), hallController.createHall);
router.put('/:id', requireOwner, validate(hallSchema), hallController.updateHall);
router.delete('/:id', requireOwner, hallController.deleteHall);

module.exports = router;
