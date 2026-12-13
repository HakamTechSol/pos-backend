const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staffController');
const { authenticate } = require('../middleware/auth');
const { requireOwnerOrManager } = require('../middleware/roleCheck');
const { validate, staffSchema, staffUpdateSchema } = require('../utils/validators');

router.use(authenticate, requireOwnerOrManager);

router.get('/', staffController.getAllStaff);
router.get('/:id', staffController.getStaffById);
router.post('/', validate(staffSchema), staffController.createStaff);
router.put('/:id', validate(staffUpdateSchema), staffController.updateStaff);
router.put('/:id/toggle-status', staffController.toggleStatus);
router.put('/:id/restore', staffController.restoreStaff);
router.delete('/:id', staffController.deleteStaff);

module.exports = router;
