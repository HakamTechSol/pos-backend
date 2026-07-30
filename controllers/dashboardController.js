const { Booking, Hall, Payment, User } = require('../models');
const { Op, fn, col, literal } = require('sequelize');
const { ROLES } = require('../utils/constants');

class DashboardController {
  constructor() {
    this.getStats = this.getStats.bind(this);
    this.getRevenue = this.getRevenue.bind(this);
    this.getBookingTrends = this.getBookingTrends.bind(this);
    this.getMonthlyStats = this.getMonthlyStats.bind(this);
    this.getRecentBookings = this.getRecentBookings.bind(this);
  }

  buildBookingScope(userId, role) {
    const where = {};
    const include = [{ model: Hall, as: 'hall', attributes: ['id', 'name', 'owner_id', 'manager_id'], required: true }];

    if (role === ROLES.OWNER) {
      include[0].where = { owner_id: userId };
    } else if (role === ROLES.MANAGER) {
      include[0].where = { manager_id: userId };
    }

    return { where, include };
  }

  buildHallWhere(userId, role) {
    if (role === ROLES.OWNER) {
      return { owner_id: userId };
    }

    if (role === ROLES.MANAGER) {
      return { manager_id: userId };
    }

    return {};
  }

  async getRevenueSummary(userId, role) {
    const bookingInclude = {
      model: Booking,
      as: 'booking',
      attributes: [],
      required: true,
      include: [
        {
          model: Hall,
          as: 'hall',
          attributes: [],
          where: this.buildHallWhere(userId, role),
          required: true
        }
      ]
    };

    const result = await Payment.findOne({
      include: [bookingInclude],
      attributes: [[
        fn(
          'COALESCE',
          fn(
            'SUM',
            literal("CASE WHEN `Payment`.`payment_type` = 'refund' THEN -`Payment`.`amount` ELSE `Payment`.`amount` END")
          ),
          0
        ),
        'net_revenue'
      ]],
      raw: true
    });

    return parseFloat(result?.net_revenue || 0);
  }

  async getStats(req, res, next) {
    try {
      const userId = req.user.id;
      const role = req.user.role;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const hallWhere = this.buildHallWhere(userId, role);
      const { where, include } = this.buildBookingScope(userId, role);

      const response = {
        total_users: 0,
        total_halls: 0,
        total_bookings: 0,
        today_bookings: 0,
        upcoming_bookings: 0,
        completed_bookings: 0,
        total_revenue: 0,
        pending_amount: 0
      };

      const [totalUsers, totalHalls, totalBookings, todayBookings, upcomingBookings, completedBookings, pendingAmountRow, totalRevenue] = await Promise.all([
        role === ROLES.OWNER ? User.count({ where: { deleted_at: null } }) : Promise.resolve(0),
        Hall.count({ where: hallWhere }),
        Booking.count({
          where: {
            ...where,
            status: { [Op.ne]: 'cancelled' }
          },
          include,
          distinct: true
        }),
        Booking.count({
          where: {
            ...where,
            event_date: today,
            status: { [Op.ne]: 'cancelled' }
          },
          include,
          distinct: true
        }),
        Booking.count({
          where: {
            ...where,
            event_date: { [Op.gte]: today },
            status: { [Op.in]: ['pending', 'confirmed'] }
          },
          include,
          distinct: true
        }),
        Booking.count({
          where: {
            ...where,
            status: 'completed'
          },
          include,
          distinct: true
        }),
        Booking.findOne({
          where: {
            ...where,
            status: { [Op.in]: ['pending', 'confirmed'] }
          },
          include,
          attributes: [[fn('COALESCE', fn('SUM', col('remaining_amount')), 0), 'total']],
          raw: true
        }),
        this.getRevenueSummary(userId, role)
      ]);

      response.total_users = totalUsers;
      response.total_halls = totalHalls;
      response.total_bookings = totalBookings;
      response.today_bookings = todayBookings;
      response.upcoming_bookings = upcomingBookings;
      response.completed_bookings = completedBookings;
      response.pending_amount = parseFloat(pendingAmountRow?.total || 0);
      response.total_revenue = totalRevenue;

      res.json({
        success: true,
        data: response
      });
    } catch (error) {
      next(error);
    }
  }

  async getRevenue(req, res, next) {
    try {
      const userId = req.user.id;
      const role = req.user.role;
      const { from_date, to_date } = req.query;

      const { where, include } = this.buildBookingScope(userId, role);

      if (from_date) {
        where.event_date = { ...where.event_date, [Op.gte]: from_date };
      }
      if (to_date) {
        where.event_date = { ...where.event_date, [Op.lte]: to_date };
      }

      const bookings = await Booking.findAll({
        where,
        include,
        attributes: ['event_date', 'total_amount', 'advance_amount', 'remaining_amount', 'status'],
        raw: true
      });

      const revenueByDate = {};
      bookings.forEach(booking => {
        const date = booking.event_date;
        if (!revenueByDate[date]) {
          revenueByDate[date] = { total_bookings: 0, total_amount: 0, advance_amount: 0, pending_amount: 0 };
        }
        revenueByDate[date].total_bookings++;
        revenueByDate[date].total_amount += parseFloat(booking.total_amount);
        revenueByDate[date].advance_amount += parseFloat(booking.advance_amount);
        if (['pending', 'confirmed'].includes(booking.status)) {
          revenueByDate[date].pending_amount += parseFloat(booking.remaining_amount);
        }
      });

      const revenue = Object.entries(revenueByDate).map(([date, data]) => ({
        date,
        ...data
      })).sort((a, b) => new Date(a.date) - new Date(b.date));

      const totalRevenue = revenue.reduce((sum, r) => sum + r.advance_amount, 0);
      const totalBookings = revenue.reduce((sum, r) => sum + r.total_bookings, 0);
      const totalPending = revenue.reduce((sum, r) => sum + r.pending_amount, 0);

      res.json({
        success: true,
        data: {
          revenue,
          summary: {
            total_revenue: totalRevenue,
            total_bookings: totalBookings,
            pending_amount: totalPending
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async getBookingTrends(req, res, next) {
    try {
      const userId = req.user.id;
      const role = req.user.role;
      const { days = 30 } = req.query;

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(days));

      const { where, include } = this.buildBookingScope(userId, role);

      const bookings = await Booking.findAll({
        where: {
          ...where,
          created_at: { [Op.gte]: startDate },
          status: { [Op.ne]: 'cancelled' }
        },
        include,
        attributes: ['created_at', 'event_date'],
        raw: true
      });

      const trends = {};
      for (let i = 0; i < parseInt(days); i++) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const dateStr = date.toISOString().split('T')[0];
        trends[dateStr] = 0;
      }

      bookings.forEach(booking => {
        const dateStr = new Date(booking.created_at).toISOString().split('T')[0];
        if (trends[dateStr] !== undefined) {
          trends[dateStr]++;
        }
      });

      const trendData = Object.entries(trends).map(([date, count]) => ({ date, count }))
        .sort((a, b) => new Date(a.date) - new Date(b.date));

      res.json({
        success: true,
        data: trendData
      });
    } catch (error) {
      next(error);
    }
  }

  async getMonthlyStats(req, res, next) {
    try {
      const userId = req.user.id;
      const role = req.user.role;
      const { year = new Date().getFullYear() } = req.query;

      const { where, include } = this.buildBookingScope(userId, role);

      const monthlyStats = [];

      for (let month = 0; month < 12; month++) {
        const monthStart = new Date(parseInt(year), month, 1);
        const monthEnd = new Date(parseInt(year), month + 1, 0);

        const bookings = await Booking.findAll({
          where: {
            ...where,
            event_date: { [Op.between]: [monthStart, monthEnd] },
            status: { [Op.ne]: 'cancelled' }
          },
          include,
          attributes: ['id', 'total_amount', 'advance_amount', 'remaining_amount', 'status'],
          raw: true
        });

        monthlyStats.push({
          month: month + 1,
          month_name: new Date(parseInt(year), month).toLocaleString('en-US', { month: 'short' }),
          bookings_count: bookings.length,
          total_amount: bookings.reduce((sum, b) => sum + parseFloat(b.total_amount), 0),
          advance_amount: bookings.reduce((sum, b) => sum + parseFloat(b.advance_amount), 0),
          pending_amount: bookings
            .filter((b) => ['pending', 'confirmed'].includes(b.status))
            .reduce((sum, b) => sum + parseFloat(b.remaining_amount), 0)
        });
      }

      res.json({
        success: true,
        data: {
          year: parseInt(year),
          monthly_stats: monthlyStats
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async getRecentBookings(req, res, next) {
    try {
      const userId = req.user.id;
      const role = req.user.role;
      const { limit = 10 } = req.query;

      const { where, include } = this.buildBookingScope(userId, role);

      const bookings = await Booking.findAll({
        where,
        include,
        order: [['created_at', 'DESC']],
        limit: parseInt(limit)
      });

      res.json({
        success: true,
        data: bookings
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new DashboardController();
