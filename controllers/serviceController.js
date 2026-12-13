const serviceService = require('../services/serviceService');
const { logActivity } = require('../middleware/logger');

class ServiceController {
  async getAllServices(req, res, next) {
    try {
      const services = await serviceService.getAllServices(req.query);
      res.json({
        success: true,
        data: services
      });
    } catch (error) {
      next(error);
    }
  }

  async getServiceById(req, res, next) {
    try {
      const service = await serviceService.getServiceById(req.params.id);
      res.json({
        success: true,
        data: service
      });
    } catch (error) {
      next(error);
    }
  }

  async createService(req, res, next) {
    try {
      const service = await serviceService.createService(req.body);
      await logActivity(req, 'create', 'service', service.id);

      res.status(201).json({
        success: true,
        message: 'Service created successfully',
        data: service
      });
    } catch (error) {
      next(error);
    }
  }

  async updateService(req, res, next) {
    try {
      const service = await serviceService.updateService(req.params.id, req.body);
      await logActivity(req, 'update', 'service', service.id);

      res.json({
        success: true,
        message: 'Service updated successfully',
        data: service
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteService(req, res, next) {
    try {
      const result = await serviceService.deleteService(req.params.id);
      await logActivity(req, 'delete', 'service', req.params.id);

      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ServiceController();
