const { Notification, User } = require('../models');
const { Op } = require('sequelize');
const AppError = require('../utils/AppError');

class NotificationService {
  async getUserNotifications(userId, options = {}) {
    const { page = 1, limit = 10, is_read, type } = options;
    const offset = (page - 1) * limit;

    const where = { user_id: userId };
    
    if (is_read !== undefined) {
      where.is_read = is_read === 'true';
    }
    
    if (type) {
      where.type = type;
    }

    const { count, rows } = await Notification.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset,
      order: [['created_at', 'DESC']]
    });

    const unreadCount = await Notification.count({
      where: { user_id: userId, is_read: false }
    });

    return {
      notifications: rows,
      unread_count: unreadCount,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(count / limit)
      }
    };
  }

  async markAsRead(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, user_id: userId }
    });

    if (!notification) {
      throw new AppError('Notification not found', 404);
    }

    await notification.update({ is_read: true });
    return { message: 'Notification marked as read' };
  }

  async markAllAsRead(userId) {
    await Notification.update(
      { is_read: true },
      { where: { user_id: userId, is_read: false } }
    );

    return { message: 'All notifications marked as read' };
  }

  async createNotification(userId, title, message, type = 'system') {
    const notification = await Notification.create({
      user_id: userId,
      title,
      message,
      type
    });

    return notification;
  }

  async deleteNotification(notificationId, userId) {
    const notification = await Notification.findOne({
      where: { id: notificationId, user_id: userId }
    });

    if (!notification) {
      throw new AppError('Notification not found', 404);
    }

    await notification.destroy();
    return { message: 'Notification deleted' };
  }

  async getUnreadCount(userId) {
    const count = await Notification.count({
      where: { user_id: userId, is_read: false }
    });

    return { unread_count: count };
  }
}

module.exports = new NotificationService();
