const { Booking, Hall, Payment, sequelize } = require('../models');
const { Op } = require('sequelize');
const { ROLES } = require('../utils/constants');

class ReportController {
  _getBaseWhere(userId, role) {
    return {};
  }

  _getHallWhere(userId, role) {
    if (role === ROLES.OWNER) {
      return { owner_id: userId };
    }
    if (role === ROLES.MANAGER) {
      return { manager_id: userId };
    }
    return {};
  }

  async getRevenueReport(req, res, next) {
    try {
      const { from_date, to_date } = req.query;
      const hallWhere = this._getHallWhere(req.user.id, req.user.role);

      const bookings = await Booking.findAll({
        where: {
          ...this._getBaseWhere(req.user.id, req.user.role),
          ...(from_date && to_date ? { event_date: { [Op.between]: [from_date, to_date] } } : {}),
          status: { [Op.notIn]: ['cancelled'] }
        },
        include: [
          {
            model: Hall,
            as: 'hall',
            attributes: ['id', 'name'],
            where: Object.keys(hallWhere).length ? hallWhere : undefined,
            required: false
          }
        ],
        attributes: [
          'id',
          'customer_name',
          'event_date',
          'total_amount',
          'advance_amount',
          'remaining_amount',
          'status'
        ],
        order: [['event_date', 'DESC']]
      });

      const totalRevenue = bookings.reduce((sum, b) => sum + parseFloat(b.total_amount), 0);
      const totalCollected = bookings.reduce((sum, b) => sum + parseFloat(b.advance_amount), 0);
      const totalPending = bookings.reduce((sum, b) => sum + parseFloat(b.remaining_amount), 0);

      res.json({
        success: true,
        data: {
          summary: { totalRevenue, totalCollected, totalPending },
          bookings
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async getMonthlySummary(req, res, next) {
    try {
      const { year } = req.query;
      const targetYear = year || new Date().getFullYear();
      const hallWhere = this._getHallWhere(req.user.id, req.user.role);

      const [results] = await sequelize.query(`
        SELECT 
          MONTH(b.event_date) as month,
          COUNT(*) as booking_count,
          SUM(b.total_amount) as revenue,
          SUM(b.advance_amount) as collected,
          SUM(b.remaining_amount) as pending
        FROM bookings b
        INNER JOIN properties h ON b.hall_id = h.id
        WHERE YEAR(b.event_date) = :year
          AND b.status != 'cancelled'
          AND b.deleted_at IS NULL
          ${hallWhere.owner_id ? 'AND h.owner_id = :userId' : ''}
          ${hallWhere.manager_id ? 'AND h.manager_id = :userId' : ''}
        GROUP BY MONTH(b.event_date)
        ORDER BY month ASC
      `, {
        replacements: { year: targetYear, userId: req.user.id },
        type: sequelize.QueryTypes.SELECT
      });

      const monthly = Array.from({ length: 12 }, (_, i) => ({
        month: i + 1,
        booking_count: 0,
        revenue: 0,
        collected: 0,
        pending: 0
      }));

      (Array.isArray(results) ? results : [results]).forEach(row => {
        if (row && row.month) {
          monthly[row.month - 1] = {
            month: parseInt(row.month),
            booking_count: parseInt(row.booking_count) || 0,
            revenue: parseFloat(row.revenue) || 0,
            collected: parseFloat(row.collected) || 0,
            pending: parseFloat(row.pending) || 0
          };
        }
      });

      res.json({
        success: true,
        data: monthly
      });
    } catch (error) {
      next(error);
    }
  }

  async getHallPerformance(req, res, next) {
    try {
      const hallWhere = this._getHallWhere(req.user.id, req.user.role);

      const halls = await Hall.findAll({
        where: hallWhere,
        include: [
          {
            model: Booking,
            as: 'bookings',
            where: { status: { [Op.notIn]: ['cancelled'] } },
            required: false
          }
        ]
      });

      const performance = halls.map(hall => {
        const bookings = hall.bookings || [];
        const totalRevenue = bookings.reduce((sum, b) => sum + parseFloat(b.total_amount), 0);
        const totalBookings = bookings.length;
        return {
          hall_id: hall.id,
          hall_name: hall.name,
          total_bookings: totalBookings,
          total_revenue: totalRevenue,
          capacity: hall.capacity
        };
      });

      res.json({
        success: true,
        data: performance
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ReportController();
