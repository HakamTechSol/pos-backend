const eventBus = require('./eventBus');
const socketEmitter = require('./socketEmitter');
const auditLogService = require('./auditLogService');

class EventSubscriber {
  static registerAll() {
    eventBus.on('booking:created', ({ booking, userId }) => {
      if (booking.hall) {
        socketEmitter.broadcastBookingCreated(booking, booking.hall_id, booking.hall.owner_id);
      }
    });

    eventBus.on('booking:updated', ({ booking, userId }) => {
      if (booking.hall) {
        socketEmitter.broadcastBookingUpdated(booking, booking.hall_id, booking.hall.owner_id);
      }
    });

    eventBus.on('booking:cancelled', ({ booking, userId }) => {
      if (booking.hall) {
        socketEmitter.broadcastBookingUpdated(booking, booking.hall_id, booking.hall.owner_id);
      }
    });

    eventBus.on('payment:added', ({ payment, bookingId, userId, hall }) => {
      socketEmitter.broadcastPaymentAdded(payment, bookingId, hall?.id || null, hall?.owner_id || userId);
    });

    eventBus.on('payment:deleted', ({ paymentId, bookingId, userId }) => {
      socketEmitter.broadcastDashboardRefresh(userId);
    });

    eventBus.on('hall:created', ({ hall, userId }) => {
      socketEmitter.broadcastDashboardRefresh(userId);
    });

    eventBus.on('hall:updated', ({ hall, userId }) => {
      socketEmitter.broadcastDashboardRefresh(userId);
    });

    eventBus.on('hall:deleted', ({ hallId, userId }) => {
      socketEmitter.broadcastDashboardRefresh(userId);
    });
  }
}

module.exports = EventSubscriber;
