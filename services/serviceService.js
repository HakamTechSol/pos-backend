const { Service } = require('../models');
const { Op } = require('sequelize');
const AppError = require('../utils/AppError');

class ServiceService {
  async getAllServices(options = {}) {
    const { service_type, status, search } = options;
    const where = {};

    if (service_type) {
      where.service_type = service_type;
    }

    if (status) {
      where.status = status;
    }

    if (search) {
      where[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { description: { [Op.like]: `%${search}%` } }
      ];
    }

    return Service.findAll({
      where,
      order: [['name', 'ASC']]
    });
  }

  async getServiceById(serviceId) {
    const service = await Service.findByPk(serviceId);

    if (!service) {
      throw new AppError('Service not found', 404);
    }

    return service;
  }

  async createService(data) {
    return Service.create({
      name: data.name,
      service_type: data.service_type || 'custom',
      description: data.description || null,
      price: data.price,
      status: data.status || 'active'
    });
  }

  async updateService(serviceId, data) {
    const service = await Service.findByPk(serviceId);

    if (!service) {
      throw new AppError('Service not found', 404);
    }

    const updateData = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.service_type !== undefined) updateData.service_type = data.service_type;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.price !== undefined) updateData.price = data.price;
    if (data.status !== undefined) updateData.status = data.status;

    await service.update(updateData);
    return service;
  }

  async deleteService(serviceId) {
    const service = await Service.findByPk(serviceId);

    if (!service) {
      throw new AppError('Service not found', 404);
    }

    await service.update({ status: 'inactive' });
    return { message: 'Service deactivated successfully' };
  }
}

module.exports = new ServiceService();
