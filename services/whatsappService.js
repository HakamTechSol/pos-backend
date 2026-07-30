class WhatsAppService {
  async sendMessage(phone, message) {
    console.log(`[WhatsApp API] Sending message to ${phone}`);
    console.log(`[WhatsApp API] Message: ${message}`);
    
    return {
      success: true,
      message: 'WhatsApp integration is a placeholder',
      phone,
      content: message
    };
  }

  async sendBookingConfirmation(booking) {
    const message = `Dear ${booking.customer_name},

Your booking has been confirmed!

Hall: ${booking.hall_name}
Date: ${booking.event_date}
Time: ${booking.event_type.toUpperCase()}
Event: ${booking.event_time || 'N/A'}

Total Amount: Rs. ${booking.total_amount}
Advance Paid: Rs. ${booking.advance_amount}
Remaining: Rs. ${booking.remaining_amount}

Thank you for choosing us!

- Wedding Hall POS`;

    return this.sendMessage(booking.phone, message);
  }

  async sendPaymentReminder(booking) {
    const message = `Dear ${booking.customer_name},

This is a reminder for your upcoming event.

Hall: ${booking.hall_name}
Date: ${booking.event_date}

Remaining Balance: Rs. ${booking.remaining_amount}

Please clear your payment before the event date.

- Wedding Hall POS`;

    return this.sendMessage(booking.phone, message);
  }

  async sendPaymentConfirmation(booking, payment) {
    const message = `Dear ${booking.customer_name},

Payment received successfully!

Amount: Rs. ${payment.amount}
Payment Type: ${payment.payment_type.toUpperCase()}
Date: ${payment.payment_date}

Total Paid: Rs. ${booking.advance_amount}
Remaining: Rs. ${booking.remaining_amount}

Thank you!

- Wedding Hall POS`;

    return this.sendMessage(booking.phone, message);
  }
}

module.exports = new WhatsAppService();
