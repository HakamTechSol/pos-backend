const { Booking, Hall, Payment } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const { getDataScope } = require('../utils/constants');

class ReportController {
  constructor() {
    this.getRevenueReport = this.getRevenueReport.bind(this);
    this.getMonthlySummary = this.getMonthlySummary.bind(this);
    this.getHallPerformance = this.getHallPerformance.bind(this);
  }

  _getBaseWhere(userId, role) {
    return {};
  }

  _getHallWhere(userId, role) {
    return getDataScope({ id: userId, role });
  }

  _buildDateFilter(month, year) {
    const targetYear = parseInt(year, 10) || new Date().getFullYear();
    const targetMonth = month !== undefined ? parseInt(month, 10) : null;

    if (targetMonth) {
      const monthStart = new Date(targetYear, targetMonth - 1, 1);
      const monthEnd = new Date(targetYear, targetMonth, 0, 23, 59, 59, 999);
      return { [Op.between]: [monthStart, monthEnd] };
    }

    const yearStart = new Date(targetYear, 0, 1);
    const yearEnd = new Date(targetYear, 11, 31, 23, 59, 59, 999);
    return { [Op.between]: [yearStart, yearEnd] };
  }

  async getRevenueReport(req, res, next) {
    try {
      const { month, year } = req.query;
      const hallWhere = this._getHallWhere(req.user.id, req.user.role);

      const bookings = await Booking.findAll({
        where: {
          ...this._getBaseWhere(req.user.id, req.user.role),
          event_date: this._buildDateFilter(month, year),
          status: { [Op.notIn]: ['cancelled'] }
        },
        include: [
          {
            model: Hall,
            as: 'hall',
            attributes: ['id', 'name'],
            where: Object.keys(hallWhere).length ? hallWhere : undefined,
            required: true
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
      const { month, year } = req.query;
      const targetYear = parseInt(year, 10) || new Date().getFullYear();
      const targetMonth = month !== undefined ? parseInt(month, 10) : null;
      const hallWhere = this._getHallWhere(req.user.id, req.user.role);

      const monthFilter = targetMonth
        ? 'AND MONTH(b.event_date) = :month'
        : '';

      const results = await sequelize.query(`
        SELECT 
          MONTH(b.event_date) as month,
          COUNT(*) as booking_count,
          SUM(b.total_amount) as revenue,
          SUM(b.advance_amount) as collected,
          SUM(b.remaining_amount) as pending
        FROM bookings b
        INNER JOIN properties h ON b.property_id = h.id
        WHERE YEAR(b.event_date) = :year
          ${monthFilter}
          AND b.status != 'cancelled'
          AND b.deleted_at IS NULL
          AND h.deleted_at IS NULL
          ${hallWhere.owner_id ? 'AND h.owner_id = :userId' : ''}
          ${hallWhere.manager_id ? 'AND h.manager_id = :userId' : ''}
        GROUP BY MONTH(b.event_date)
        ORDER BY month ASC
      `, {
        replacements: {
          year: targetYear,
          month: targetMonth,
          userId: req.user.id
        },
        type: sequelize.QueryTypes.SELECT
      });

      if (targetMonth) {
        const row = Array.isArray(results) ? results[0] : results;
        res.json({
          success: true,
          data: [{
            month: targetMonth,
            booking_count: parseInt(row?.booking_count || 0, 10),
            revenue: parseFloat(row?.revenue || 0),
            collected: parseFloat(row?.collected || 0),
            pending: parseFloat(row?.pending || 0)
          }]
        });
      } else {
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
      }
    } catch (error) {
      next(error);
    }
  }

  async getHallPerformance(req, res, next) {
    try {
      const { month, year } = req.query;
      const hallWhere = this._getHallWhere(req.user.id, req.user.role);
      const dateFilter = this._buildDateFilter(month, year);

      const halls = await Hall.findAll({
        where: hallWhere,
        include: [
          {
            model: Booking,
            as: 'bookings',
            where: {
              event_date: dateFilter,
              status: { [Op.notIn]: ['cancelled'] }
            },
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
