const staffService = require('../services/staffService');

class StaffController {
  async getAllStaff(req, res, next) {
    try {
      const staff = await staffService.getAllStaff(req.user.id, req.user.role, req.query);
      res.json({
        success: true,
        data: staff
      });
    } catch (error) {
      next(error);
    }
  }

  async createStaff(req, res, next) {
    try {
      const staff = await staffService.createStaff(req.body, req.user.id, req.user.role);
      res.status(201).json({
        success: true,
        message: 'Staff created successfully',
        data: staff
      });
    } catch (error) {
      next(error);
    }
  }

  async getStaffById(req, res, next) {
    try {
      const staff = await staffService.getStaffById(req.params.id, req.user.id, req.user.role);
      res.json({
        success: true,
        data: staff
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStaff(req, res, next) {
    try {
      const staff = await staffService.updateStaff(req.params.id, req.body, req.user.id, req.user.role);
      res.json({
        success: true,
        message: 'Staff updated successfully',
        data: staff
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleStatus(req, res, next) {
    try {
      const staff = await staffService.toggleStaffStatus(req.params.id, req.user.id, req.user.role);
      res.json({
        success: true,
        message: `Staff ${staff.status === 'active' ? 'activated' : 'deactivated'} successfully`,
        data: staff
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteStaff(req, res, next) {
    try {
      const result = await staffService.deleteStaff(req.params.id, req.user.id, req.user.role);
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async restoreStaff(req, res, next) {
    try {
      const staff = await staffService.restoreStaff(req.params.id, req.user.id, req.user.role);
      res.json({
        success: true,
        message: 'Staff restored successfully',
        data: staff
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new StaffController();
