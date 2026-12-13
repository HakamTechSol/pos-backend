const authService = require('../services/authService');
const AppError = require('../utils/AppError');
const { ROLES } = require('../utils/constants');

class AuthController {
  async register(req, res, next) {
    try {
      const { role = ROLES.MANAGER } = req.body;
      const currentUser = req.user;

      if (role === ROLES.OWNER && currentUser.role !== ROLES.ADMIN) {
        throw new AppError('Only admin can create owner accounts', 403);
      }

      if (role === ROLES.ADMIN && currentUser.role !== ROLES.ADMIN) {
        throw new AppError('Only admin can create admin accounts', 403);
      }

      if (role === ROLES.MANAGER && currentUser.role !== ROLES.OWNER) {
        throw new AppError('Only owner can create manager accounts', 403);
      }

      const ownerId = role === ROLES.MANAGER ? currentUser.id : null;

      const result = await authService.register(req.body, currentUser.id, ownerId);
      res.status(201).json({
        success: true,
        message: 'Registration successful',
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async login(req, res, next) {
    try {
      const { email, password } = req.body;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const result = await authService.login(email, password, ipAddress);
      
      res.json({
        success: true,
        message: 'Login successful',
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async getProfile(req, res, next) {
    try {
      const user = await authService.getProfile(req.user.id);
      
      res.json({
        success: true,
        data: user
      });
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req, res, next) {
    try {
      const { name, phone } = req.body;
      const user = await authService.updateProfile(req.user.id, { name, phone });

      res.json({
        success: true,
        message: 'Profile updated successfully',
        data: user
      });
    } catch (error) {
      next(error);
    }
  }

  async changePassword(req, res, next) {
    try {
      const { oldPassword, newPassword } = req.body;
      const result = await authService.changePassword(req.user.id, oldPassword, newPassword);
      
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async getAllUsers(req, res, next) {
    try {
      const result = await authService.getAllUsers(req.query, req.user.id, req.user.role);
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async updateUser(req, res, next) {
    try {
      const adminUserId = req.user?.id;
      const user = await authService.updateUser(req.params.id, req.body, adminUserId);
      
      res.json({
        success: true,
        message: 'User updated successfully',
        data: user
      });
    } catch (error) {
      next(error);
    }
  }

  async setUserPassword(req, res, next) {
    try {
      const adminUserId = req.user?.id;
      const result = await authService.setUserPassword(req.params.id, req.body.newPassword, adminUserId);

      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async toggleUserStatus(req, res, next) {
    try {
      const adminUserId = req.user?.id;
      const result = await authService.toggleUserStatus(req.params.id, adminUserId);
      
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteUser(req, res, next) {
    try {
      const result = await authService.deleteUser(req.params.id, req.user.id);
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async refresh(req, res, next) {
    try {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        return res.status(400).json({
          success: false,
          message: 'Refresh token is required'
        });
      }

      const result = await authService.refresh(refreshToken);
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async logout(req, res, next) {
    try {
      const result = await authService.logout(req.user.id);
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AuthController();
