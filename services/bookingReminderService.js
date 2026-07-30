const { Op } = require('sequelize');
const { Booking, Hall, Notification } = require('../models');
const whatsappService = require('./whatsappService');
const emailService = require('./emailService');

const CHECK_INTERVAL = 60 * 60 * 1000;

class BookingReminderService {
  start() {
    this.runReminderCheck();
    setInterval(() => this.runReminderCheck(), CHECK_INTERVAL);
  }

  async runReminderCheck() {
    try {
      await this.checkDuePayments();
      await this.checkUpcomingEvents();
    } catch (error) {
      console.error('Reminder check failed:', error);
    }
  }

  async checkDuePayments() {
    const today = new Date();
    const sevenDaysFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);

    const bookings = await Booking.findAll({
      where: {
        event_date: { [Op.between]: [today, sevenDaysFromNow] },
        remaining_amount: { [Op.gt]: 0 },
        status: { [Op.in]: ['pending', 'confirmed'] }
      },
      include: [
        { model: Hall, as: 'hall', attributes: ['id', 'name', 'owner_id', 'manager_id'] }
      ]
    });

    for (const booking of bookings) {
      await Notification.create({
        user_id: booking.hall.owner_id,
        title: 'Payment Reminder',
        message: `${booking.customer_name} has pending payment of Rs. ${booking.remaining_amount} for ${booking.hall.name} on ${booking.event_date}`,
        type: 'reminder'
      });
    }
  }

  async checkUpcomingEvents() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const dayAfter = new Date(tomorrow);
    dayAfter.setDate(dayAfter.getDate() + 1);

    const bookings = await Booking.findAll({
      where: {
        event_date: {
          [Op.between]: [tomorrow, dayAfter]
        },
        status: { [Op.in]: ['pending', 'confirmed'] }
      },
      include: [
        { model: Hall, as: 'hall', attributes: ['id', 'name', 'owner_id', 'manager_id'] }
      ]
    });

    for (const booking of bookings) {
      await Notification.create({
        user_id: booking.hall.owner_id,
        title: 'Event Tomorrow',
        message: `${booking.customer_name}'s event is tomorrow at ${booking.hall.name}`,
        type: 'reminder'
      });
    }
  }
}

module.exports = new BookingReminderService();
