const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staffController');
const { authenticate } = require('../middleware/auth');
const { requireOwner } = require('../middleware/roleCheck');
const { validate, staffSchema, staffUpdateSchema } = require('../utils/validators');

router.use(authenticate, requireOwner);

router.get('/', staffController.getAllStaff);
router.get('/:id', staffController.getStaffById);
router.post('/', validate(staffSchema), staffController.createStaff);
router.put('/:id', validate(staffUpdateSchema), staffController.updateStaff);
router.delete('/:id', staffController.deleteStaff);

module.exports = router;
