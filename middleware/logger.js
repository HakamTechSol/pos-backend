const logger = require('../config/logger');
const { AuditLog } = require('../models');

const logActivity = async (req, action, entityType, entityId = null, oldValue = null, newValue = null) => {
  try {
    await AuditLog.create({
      user_id: req.user.id,
      action,
      entity_type: entityType,
      entity_id: entityId,
      old_value: oldValue,
      new_value: newValue,
      ip_address: req.ip || req.connection.remoteAddress
    });
  } catch (error) {
    logger.error('Failed to log activity:', error);
  }
};

const auditLogger = (action, entityType) => {
  return async (req, res, next) => {
    res.on('finish', async () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const entityId = req.params.id || (res.locals && res.locals.entityId);
        await logActivity(
          req,
          action,
          entityType,
          entityId,
          req.body.oldValue,
          req.body
        );
      }
    });
    next();
  };
};

module.exports = { logActivity, auditLogger };
