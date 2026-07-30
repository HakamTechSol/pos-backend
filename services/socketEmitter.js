class SocketEmitter {
  constructor() {
    this.io = null;
  }

  init(io) {
    this.io = io;
  }

  emitToUser(userId, event, data) {
    if (!this.io) return;
    this.io.to(`user_${userId}`).emit(event, data);
  }

  emitToHall(hallId, event, data) {
    if (!this.io) return;
    this.io.to(`hall_${hallId}`).emit(event, data);
  }

  emitToHallOwners(hallId, ownerIds, event, data) {
    if (!this.io) return;
    ownerIds.forEach(ownerId => {
      this.io.to(`user_${ownerId}`).emit(event, data);
    });
    this.io.to(`hall_${hallId}`).emit(event, data);
  }

  broadcastBookingCreated(booking, hallId, ownerId) {
    this.emitToUser(ownerId, 'booking:created', booking);
    this.emitToHall(hallId, 'booking:created', booking);
  }

  broadcastBookingUpdated(booking, hallId, ownerId) {
    this.emitToUser(ownerId, 'booking:updated', booking);
    this.emitToHall(hallId, 'booking:updated', booking);
  }

  broadcastPaymentAdded(payment, bookingId, hallId, ownerId) {
    this.emitToUser(ownerId, 'payment:added', { payment, booking_id: bookingId });
    this.emitToHall(hallId, 'payment:added', { payment, booking_id: bookingId });
  }

  broadcastDashboardRefresh(userId) {
    this.emitToUser(userId, 'dashboard:refresh', { timestamp: new Date() });
  }

  sendNotification(userId, notification) {
    this.emitToUser(userId, 'notification:new', notification);
  }
}

module.exports = new SocketEmitter();
