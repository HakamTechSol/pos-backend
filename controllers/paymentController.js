const paymentService = require('../services/paymentService');
const { logActivity } = require('../middleware/logger');

class PaymentController {
  async getPaymentsByBooking(req, res, next) {
    try {
      const result = await paymentService.getPaymentsByBooking(req.params.bookingId, req.user.id, req.user.role);
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async addPayment(req, res, next) {
    try {
      const result = await paymentService.addPayment(req.body, req.user.id, req.user.role);
      await logActivity(req, 'create', 'payment', result.payments[0]?.id);
      
      if (req.io) {
        const hallId = result.booking?.hall_id;
        const bookingId = result.booking?.id;
        if (hallId) {
          req.io.to(`hall_${hallId}`).emit('payment:added', { booking_id: bookingId });
          req.io.to(`booking_${bookingId}`).emit('payment:added', { booking_id: bookingId, payments: result.payments });
        }
        req.io.to(`user_${req.user.id}`).emit('dashboard:refresh');
      }
      
      res.status(201).json({
        success: true,
        message: 'Payment added successfully',
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async deletePayment(req, res, next) {
    try {
      const result = await paymentService.deletePayment(req.params.id, req.user.id, req.user.role);
      
      if (req.io) {
        if (result.hall_id) {
          req.io.to(`hall_${result.hall_id}`).emit('payment:deleted', { booking_id: result.booking_id });
          req.io.to(`booking_${result.booking_id}`).emit('payment:deleted', { booking_id: result.booking_id });
        }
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

  async getPaymentHistory(req, res, next) {
    try {
      const result = await paymentService.getPaymentHistory(req.user.id, req.user.role, req.query);
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  async getPendingPayments(req, res, next) {
    try {
      const payments = await paymentService.getPendingPayments(req.user.id, req.user.role);
      
      res.json({
        success: true,
        data: payments
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new PaymentController();
