const bookingService = require('../services/bookingService');
const { logActivity } = require('../middleware/logger');

class BookingController {
  async getAllBookings(req, res, next) {
    try {
      const result = await bookingService.getAllBookings(req.user.id, req.user.role, req.query);
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async getBookingById(req, res, next) {
    try {
      const booking = await bookingService.getBookingById(req.params.id, req.user.id, req.user.role);
      
      res.json({
        success: true,
        data: booking
      });
    } catch (error) {
      next(error);
    }
  }

  async createBooking(req, res, next) {
    try {
      const booking = await bookingService.createBooking(req.body, req.user.id);
      await logActivity(req, 'create', 'booking', booking.id);
      
      if (req.io) {
        const hallId = booking.hall?.id;
        if (hallId) {
          req.io.to(`hall_${hallId}`).emit('booking:created', booking);
          req.io.to(`booking_${booking.id}`).emit('booking:created', booking);
        }
        req.io.to(`user_${req.user.id}`).emit('dashboard:refresh');
      }
      
      res.status(201).json({
        success: true,
        message: 'Booking created successfully',
        data: booking
      });
    } catch (error) {
      next(error);
    }
  }

  async updateBooking(req, res, next) {
    try {
      const booking = await bookingService.updateBooking(req.params.id, req.body, req.user.id, req.user.role);
      await logActivity(req, 'update', 'booking', booking.id);
      
      if (req.io) {
        const hallId = booking.hall?.id;
        if (hallId) {
          req.io.to(`hall_${hallId}`).emit('booking:updated', booking);
          req.io.to(`booking_${booking.id}`).emit('booking:updated', booking);
        }
        req.io.to(`user_${req.user.id}`).emit('dashboard:refresh');
      }
      
      res.json({
        success: true,
        message: 'Booking updated successfully',
        data: booking
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelBooking(req, res, next) {
    try {
      const result = await bookingService.cancelBooking(req.params.id, req.user.id, req.user.role);
      await logActivity(req, 'cancel', 'booking', req.params.id);
      
      if (req.io) {
        if (result.hall_id) {
          req.io.to(`hall_${result.hall_id}`).emit('booking:updated', { id: req.params.id, status: 'cancelled' });
        }
        req.io.to(`booking_${req.params.id}`).emit('booking:updated', { id: req.params.id, status: 'cancelled' });
        req.io.to(`user_${req.user.id}`).emit('dashboard:refresh');
      }
      
      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }

  async confirmBooking(req, res, next) {
    try {
      const booking = await bookingService.confirmBooking(req.params.id, req.user.id, req.user.role);
      await logActivity(req, 'confirm', 'booking', booking.id);
      
      if (req.io) {
        const hallId = booking.hall?.id;
        if (hallId) {
          req.io.to(`hall_${hallId}`).emit('booking:updated', booking);
          req.io.to(`booking_${booking.id}`).emit('booking:updated', booking);
        }
        req.io.to(`user_${req.user.id}`).emit('dashboard:refresh');
      }
      
      res.json({
        success: true,
        message: 'Booking confirmed successfully',
        data: booking
      });
    } catch (error) {
      next(error);
    }
  }

  async completeBooking(req, res, next) {
    try {
      const booking = await bookingService.completeBooking(req.params.id, req.user.id, req.user.role);
      await logActivity(req, 'complete', 'booking', booking.id);
      
      if (req.io) {
        const hallId = booking.hall?.id;
        if (hallId) {
          req.io.to(`hall_${hallId}`).emit('booking:updated', booking);
          req.io.to(`booking_${booking.id}`).emit('booking:updated', booking);
        }
        req.io.to(`user_${req.user.id}`).emit('dashboard:refresh');
      }
      
      res.json({
        success: true,
        message: 'Booking completed successfully',
        data: booking
      });
    } catch (error) {
      next(error);
    }
  }

  async getCalendarData(req, res, next) {
    try {
      const { month, year } = req.query;
      const result = await bookingService.getCalendarData(
        req.params.hallId,
        parseInt(month),
        parseInt(year),
        req.user.id,
        req.user.role
      );
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async getUpcomingBookings(req, res, next) {
    try {
      const { days } = req.query;
      const bookings = await bookingService.getUpcomingBookings(req.user.id, req.user.role, parseInt(days) || 7);
      
      res.json({
        success: true,
        data: bookings
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new BookingController();
