const auditLogService = require('../services/auditLogService');

class AuditLogController {
  async getAllLogs(req, res, next) {
    try {
      const options = {
        page: req.query.page,
        limit: req.query.limit,
        user_id: req.query.user_id,
        action: req.query.action,
        entity_type: req.query.entity_type,
        from_date: req.query.from_date,
        to_date: req.query.to_date,
        user: req.user
      };

      const result = await auditLogService.getAllLogs(options);

      res.json({
        success: true,
        data: result.logs,
        pagination: result.pagination
      });
    } catch (error) {
      next(error);
    }
  }

  async getLogsByUser(req, res, next) {
    try {
      const { userId } = req.params;
      const options = {
        page: req.query.page,
        limit: req.query.limit,
        from_date: req.query.from_date,
        to_date: req.query.to_date,
        user: req.user
      };

      const result = await auditLogService.getLogsByUser(userId, options);

      res.json({
        success: true,
        data: result.logs,
        pagination: result.pagination
      });
    } catch (error) {
      next(error);
    }
  }

  async getLogsByEntity(req, res, next) {
    try {
      const { entityType, entityId } = req.params;
      const logs = await auditLogService.getLogsByEntity(entityType, entityId, req.user);

      res.json({
        success: true,
        data: logs
      });
    } catch (error) {
      next(error);
    }
  }

  async getRecentActivity(req, res, next) {
    try {
      const { limit = 20 } = req.query;
      const logs = await auditLogService.getRecentActivity(req.user, limit);

      res.json({
        success: true,
        data: logs
      });
    } catch (error) {
      next(error);
    }
  }

  async getActivityStats(req, res, next) {
    try {
      const result = await auditLogService.getActivityStats({
        days: req.query.days,
        from_date: req.query.from_date,
        to_date: req.query.to_date,
        action: req.query.action,
        entity_type: req.query.entity_type,
        user: req.user
      });

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AuditLogController();
