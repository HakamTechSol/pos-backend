const express = require('express');
const router = express.Router();
const auditLogController = require('../controllers/auditLogController');
const { authenticate } = require('../middleware/auth');
const { requireOwnerOrManager } = require('../middleware/roleCheck');

router.use(authenticate, requireOwnerOrManager);

router.get('/', auditLogController.getAllLogs);
router.get('/recent', auditLogController.getRecentActivity);
router.get('/stats', auditLogController.getActivityStats);
router.get('/user/:userId', auditLogController.getLogsByUser);
router.get('/entity/:entityType/:entityId', auditLogController.getLogsByEntity);

module.exports = router;
