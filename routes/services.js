const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/serviceController');
const { authenticate } = require('../middleware/auth');
const { requireOwner } = require('../middleware/roleCheck');
const { validate, serviceSchema, serviceUpdateSchema } = require('../utils/validators');

router.get('/', authenticate, serviceController.getAllServices);
router.get('/:id', authenticate, serviceController.getServiceById);

router.post('/', authenticate, requireOwner, validate(serviceSchema), serviceController.createService);
router.put('/:id', authenticate, requireOwner, validate(serviceUpdateSchema), serviceController.updateService);
router.delete('/:id', authenticate, requireOwner, serviceController.deleteService);

module.exports = router;
