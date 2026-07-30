const express = require('express');
const router = express.Router();
const { Booking, Hall, Payment, User } = require('../models');
const { authenticate } = require('../middleware/auth');
const { Op } = require('sequelize');
const { escapeLike } = require('../utils/helpers');

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const { q, type } = req.query;
    
    if (!q || typeof q !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Search query is required'
      });
    }

    const cleanQuery = q.trim();
    if (cleanQuery.length < 2 || cleanQuery.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Search query must be between 2 and 100 characters'
      });
    }

    const safeQuery = escapeLike(cleanQuery);
    const userId = req.user.id;
    const role = req.user.role;

    const results = {
      bookings: [],
      halls: [],
      customers: []
    };

    const hallInclude = {
      model: Hall,
      as: 'hall',
      attributes: ['id', 'name', 'property_type', 'address', 'owner_id', 'manager_id'],
      required: true
    };

    if (role === 'owner') {
      hallInclude.where = { owner_id: userId };
    } else if (role === 'manager') {
      hallInclude.where = { manager_id: userId };
    }

    if (!type || type === 'bookings') {
      const bookingWhere = {
        [Op.or]: [
          { customer_name: { [Op.like]: `%${safeQuery}%` } },
          { phone: { [Op.like]: `%${safeQuery}%` } },
          { host_name: { [Op.like]: `%${safeQuery}%` } }
        ]
      };

      const bookings = await Booking.findAll({
        where: bookingWhere,
        include: [hallInclude],
        limit: 20,
        order: [['created_at', 'DESC']]
      });

      results.bookings = bookings;
    }

    if (!type || type === 'halls') {
      const hallWhere = {};
      if (role === 'owner') {
        hallWhere.owner_id = userId;
      } else if (role === 'manager') {
        hallWhere.manager_id = userId;
      }
      hallWhere[Op.or] = [
        { name: { [Op.like]: `%${safeQuery}%` } },
        { address: { [Op.like]: `%${safeQuery}%` } }
      ];

      const halls = await Hall.findAll({
        where: hallWhere,
        limit: 20
      });

      results.halls = halls;
    }

    if (!type || type === 'customers') {
      const customerWhere = {
        [Op.or]: [
          { customer_name: { [Op.like]: `%${safeQuery}%` } },
          { phone: { [Op.like]: `%${safeQuery}%` } }
        ]
      };

      const customers = await Booking.findAll({
        where: customerWhere,
        attributes: ['customer_name', 'phone', 'address'],
        include: [hallInclude],
        limit: 20,
        group: ['Booking.id', 'hall.id']
      });

      results.customers = customers;
    }

    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
