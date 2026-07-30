const express = require('express');
const router = express.Router();
const auditLogController = require('../controllers/auditLogController');
const { authenticate } = require('../middleware/auth');
const { requireOwner } = require('../middleware/roleCheck');

router.use(authenticate, requireOwner);

router.get('/', auditLogController.getAllLogs);
router.get('/recent', auditLogController.getRecentActivity);
router.get('/stats', auditLogController.getActivityStats);
router.get('/user/:userId', auditLogController.getLogsByUser);
router.get('/entity/:entityType/:entityId', auditLogController.getLogsByEntity);

module.exports = router;
