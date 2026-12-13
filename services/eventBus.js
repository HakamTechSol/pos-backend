const EventEmitter = require('events');

class AppEventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
  }

  emitBookingCreated(booking, userId) {
    this.emit('booking:created', { booking, userId });
  }

  emitBookingUpdated(booking, userId) {
    this.emit('booking:updated', { booking, userId });
  }

  emitBookingCancelled(booking, userId) {
    this.emit('booking:cancelled', { booking, userId });
  }

  emitPaymentAdded(payment, bookingId, userId, hall = null) {
    this.emit('payment:added', { payment, bookingId, userId, hall });
  }

  emitPaymentDeleted(paymentId, bookingId, userId) {
    this.emit('payment:deleted', { paymentId, bookingId, userId });
  }

  emitHallCreated(hall, userId) {
    this.emit('hall:created', { hall, userId });
  }

  emitHallUpdated(hall, userId) {
    this.emit('hall:updated', { hall, userId });
  }

  emitHallDeleted(hallId, userId) {
    this.emit('hall:deleted', { hallId, userId });
  }

  emitUserCreated(user, adminId) {
    this.emit('user:created', { user, adminId });
  }

  emitUserUpdated(user, adminId) {
    this.emit('user:updated', { user, adminId });
  }

  emitUserDeleted(userId, adminId) {
    this.emit('user:deleted', { userId, adminId });
  }
}

const eventBus = new AppEventBus();
module.exports = eventBus;
