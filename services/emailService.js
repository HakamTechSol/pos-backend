class EmailService {
  async sendEmail(to, subject, html) {
    console.log(`[Email Service] Sending email to: ${to}`);
    console.log(`[Email Service] Subject: ${subject}`);
    return {
      success: true,
      message: 'Email service is a placeholder. Configure nodemailer in production.',
      to,
      subject
    };
  }

  async sendBookingConfirmation(booking) {
    const html = `
      <h2>Booking Confirmed</h2>
      <p>Dear ${booking.customer_name},</p>
      <p>Your booking has been confirmed.</p>
      <table>
        <tr><td>Hall:</td><td>${booking.hall_name}</td></tr>
        <tr><td>Date:</td><td>${booking.event_date}</td></tr>
        <tr><td>Type:</td><td>${booking.event_type}</td></tr>
        <tr><td>Total:</td><td>Rs. ${booking.total_amount}</td></tr>
        <tr><td>Advance:</td><td>Rs. ${booking.advance_amount}</td></tr>
        <tr><td>Remaining:</td><td>Rs. ${booking.remaining_amount}</td></tr>
      </table>
      <p>Thank you for choosing us!</p>
    `;
    return this.sendEmail(booking.phone + '@sms.local', 'Booking Confirmed', html);
  }

  async sendPaymentReminder(booking) {
    const html = `
      <h2>Payment Reminder</h2>
      <p>Dear ${booking.customer_name},</p>
      <p>Remaining balance of Rs. ${booking.remaining_amount} is due before ${booking.event_date}.</p>
      <p>Please clear your payment at the earliest.</p>
    `;
    return this.sendEmail(booking.phone + '@sms.local', 'Payment Reminder', html);
  }
}

module.exports = new EmailService();
