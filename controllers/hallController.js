const hallService = require('../services/hallService');
const { logActivity } = require('../middleware/logger');

class HallController {
  async getAllHalls(req, res, next) {
    try {
      const result = await hallService.getAllHalls(req.user.id, req.user.role, req.query);
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async getHallById(req, res, next) {
    try {
      const hall = await hallService.getHallById(req.params.id, req.user.id, req.user.role);
      
      res.json({
        success: true,
        data: hall
      });
    } catch (error) {
      next(error);
    }
  }

  async createHall(req, res, next) {
    try {
      const hall = await hallService.createHall(req.body, req.user.id);
      await logActivity(req, 'create', 'hall', hall.id);
      
      res.status(201).json({
        success: true,
        message: 'Hall created successfully',
        data: hall
      });
    } catch (error) {
      next(error);
    }
  }

  async updateHall(req, res, next) {
    try {
      const hall = await hallService.updateHall(req.params.id, req.body, req.user.id, req.user.role);
      await logActivity(req, 'update', 'hall', hall.id);
      
      res.json({
        success: true,
        message: 'Hall updated successfully',
        data: hall
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteHall(req, res, next) {
    try {
      const result = await hallService.deleteHall(req.params.id, req.user.id, req.user.role);
      await logActivity(req, 'delete', 'hall', req.params.id);
      
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async checkAvailability(req, res, next) {
    try {
      const { date } = req.query;
      const result = await hallService.checkAvailability(req.params.id, date);
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async getHallStats(req, res, next) {
    try {
      const stats = await hallService.getHallStats(req.params.id, req.user.id, req.user.role);
      
      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new HallController();
