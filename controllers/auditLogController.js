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
        to_date: req.query.to_date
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
        to_date: req.query.to_date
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
      const logs = await auditLogService.getLogsByEntity(entityType, entityId);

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
      const logs = await auditLogService.getRecentActivity(limit);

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
      const { days = 7 } = req.query;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(days));

      const { User } = require('../models');

      const totalLogs = await auditLogService.getAllLogs({ from_date: startDate });
      const uniqueUsers = new Set(totalLogs.logs.map(log => log.user_id));

      const actionStats = {};
      totalLogs.logs.forEach(log => {
        actionStats[log.action] = (actionStats[log.action] || 0) + 1;
      });

      const topUsers = {};
      totalLogs.logs.forEach(log => {
        const userName = log.user?.name || 'Unknown';
        topUsers[userName] = (topUsers[userName] || 0) + 1;
      });

      const sortedTopUsers = Object.entries(topUsers)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));

      res.json({
        success: true,
        data: {
          total_activities: totalLogs.logs.length,
          unique_users: uniqueUsers.size,
          action_breakdown: actionStats,
          top_users: sortedTopUsers,
          period_days: parseInt(days)
        }
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AuditLogController();
