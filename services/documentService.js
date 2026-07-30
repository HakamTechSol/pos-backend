const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { Document, Booking, BookingItem, Payment, Hall, User } = require('../models');
const AppError = require('../utils/AppError');
const { formatCurrency, formatDateTime } = require('../utils/helpers');
const { ITEM_TYPE_LABELS, ROLES } = require('../utils/constants');

class DocumentService {
  async assertBookingAccess(bookingId, userId, role) {
    const booking = await Booking.findByPk(bookingId, {
      include: [{ model: Hall, as: 'hall', attributes: ['id', 'owner_id', 'manager_id', 'name'] }]
    });

    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    if (role === ROLES.OWNER && booking.hall.owner_id !== userId) {
      throw new AppError('Not authorized to access this booking document', 403);
    }

    if (role === ROLES.MANAGER && booking.hall.manager_id !== userId && booking.hall.owner_id !== userId) {
      throw new AppError('Not authorized to access this booking document', 403);
    }

    return booking;
  }

  async generateDocument(type, entityId, userId) {
    let documentData;
    let bookingId;

    switch (type) {
      case 'agreement':
        documentData = await this.generateAgreement(entityId);
        bookingId = entityId;
        break;
      case 'receipt':
        documentData = await this.generateReceipt(entityId);
        bookingId = documentData.booking_id;
        break;
      case 'invoice':
        documentData = await this.generateInvoice(entityId);
        bookingId = entityId;
        break;
      default:
        throw new AppError('Invalid document type', 400);
    }

    const requestingUser = await User.findByPk(userId, { attributes: ['id', 'role'] });
    if (!requestingUser) {
      throw new AppError('User not found', 401);
    }

    await this.assertBookingAccess(bookingId, userId, requestingUser.role);

    const doc = await this.createPDF(documentData);

    const document = await Document.create({
      booking_id: bookingId,
      document_type: type,
      document_path: doc.path
    });

    return document;
  }

  async generateAgreement(bookingId) {
    const booking = await Booking.findByPk(bookingId, {
      include: [
        { model: Hall, as: 'hall' },
        { model: User, as: 'creator' },
        { model: BookingItem, as: 'items' }
      ]
    });

    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    return {
      title: 'BOOKING AGREEMENT',
      booking_id: booking.id,
      hall_name: booking.hall.name,
      hall_location: booking.hall.location || 'N/A',
      customer_name: booking.customer_name,
      host_name: booking.host_name || 'N/A',
      phone: booking.phone,
      address: booking.address || 'N/A',
      event_date: booking.event_date,
      event_type: booking.event_type.toUpperCase(),
      event_time: booking.event_time || 'N/A',
      guest_count: booking.guest_count,
      items: booking.items || [],
      total_amount: booking.total_amount,
      advance_amount: booking.advance_amount,
      remaining_amount: booking.remaining_amount,
      status: booking.status,
      created_at: booking.created_at
    };
  }

  async generateReceipt(paymentId) {
    const payment = await Payment.findByPk(paymentId, {
      include: [
        { model: Booking, as: 'booking', include: [{ model: Hall, as: 'hall' }] },
        { model: User, as: 'collectedBy' }
      ]
    });

    if (!payment) {
      throw new AppError('Payment not found', 404);
    }

    return {
      title: 'PAYMENT RECEIPT',
      payment_id: payment.id,
      receipt_number: `RCP-${payment.id.toString().padStart(6, '0')}`,
      booking_id: payment.booking.id,
      hall_name: payment.booking.hall.name,
      customer_name: payment.booking.customer_name,
      phone: payment.booking.phone,
      amount: payment.amount,
      amount_words: this.numberToWords(payment.amount),
      payment_type: payment.payment_type.toUpperCase(),
      payment_method: payment.payment_method.toUpperCase(),
      payment_date: payment.payment_date,
      reference_number: payment.reference_number || 'N/A',
      collected_by: payment.collectedBy.name,
      total_amount: payment.booking.total_amount,
      advance_amount: payment.booking.advance_amount,
      remaining_amount: payment.booking.remaining_amount,
      created_at: payment.created_at
    };
  }

  async generateInvoice(bookingId) {
    const booking = await Booking.findByPk(bookingId, {
      include: [
        { model: Hall, as: 'hall' },
        { model: User, as: 'creator' },
        { model: BookingItem, as: 'items' },
        { model: Payment, as: 'payments', required: false }
      ]
    });

    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    return {
      title: 'FINAL INVOICE',
      invoice_number: `INV-${booking.id.toString().padStart(6, '0')}`,
      booking_id: booking.id,
      hall_name: booking.hall.name,
      hall_location: booking.hall.location || 'N/A',
      customer_name: booking.customer_name,
      host_name: booking.host_name || 'N/A',
      phone: booking.phone,
      address: booking.address || 'N/A',
      event_date: booking.event_date,
      event_type: booking.event_type.toUpperCase(),
      guest_count: booking.guest_count,
      items: booking.items || [],
      total_amount: booking.total_amount,
      payments: booking.payments || [],
      advance_amount: booking.advance_amount,
      remaining_amount: booking.remaining_amount,
      is_fully_paid: parseFloat(booking.remaining_amount) === 0,
      status: booking.status,
      created_at: booking.created_at
    };
  }

  async createPDF(data) {
    const uploadDir = path.join(__dirname, '../uploads/documents');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const fileName = `${data.title.replace(/\s+/g, '_')}_${Date.now()}.pdf`;
    const filePath = path.join(uploadDir, fileName);

    const doc = new PDFDocument({ margin: 50 });

    doc.pipe(fs.createWriteStream(filePath));

    this.drawTemplate(doc, data);

    doc.end();

    return { path: filePath, fileName };
  }

  drawTemplate(doc, data) {
    const left = 48;
    const right = 548;
    const pageWidth = right - left;
    const lineGap = 18;
    let y = 42;

    doc.rect(left, y, pageWidth, 1).fill('#d7dbe2');
    y += 8;

    doc.fillColor('#24344d')
       .font('Helvetica-Bold')
       .fontSize(20)
       .text(String(data.hall_name || 'WEDDING HALL POS SYSTEM').toUpperCase(), left, y, { width: pageWidth, align: 'center' });

    y += 23;
    doc.fillColor('#5d6778')
       .font('Helvetica')
       .fontSize(9)
       .text(data.hall_location || 'Universal booking agreement, invoice and receipt template', left, y, { width: pageWidth, align: 'center' })
       .text(`Generated on ${formatDateTime(new Date())}`, left, y + 12, { width: pageWidth, align: 'center' });

    y += 34;

    doc.roundedRect(left + 172, y, 160, 38, 4).fill('#2e436b');
    doc.fillColor('#ffffff')
       .font('Helvetica-Bold')
       .fontSize(11)
       .text(data.title, left + 178, y + 8, {
         width: 148,
         align: 'center'
       });

    doc.fillColor('#24344d')
       .fontSize(9)
       .text(`Doc #: ${data.invoice_number || data.receipt_number || `DOC-${data.booking_id || data.payment_id}`}`, right - 170, y + 2, { width: 170, align: 'right' })
       .text(`Booking #: ${data.booking_id || 'N/A'}`, right - 170, y + 13, { width: 170, align: 'right' });

    y += 52;

    y = this.drawLabeledLine(doc, 'Date', this.formatDate(data.event_date || data.payment_date), left, y, 245);
    this.drawLabeledLine(doc, 'Value', `Rs. ${formatCurrency(data.total_amount || data.amount || 0)}`, 320, y - lineGap, 228);

    y = this.drawLabeledLine(doc, 'Name of Booking Person', data.customer_name, left, y, 500);
    y = this.drawLabeledLine(doc, 'Name of Host', data.host_name || 'N/A', left, y, 500);
    y = this.drawDualLine(doc, 'Telephone Res', data.phone, 'Office', data.reference_number || 'N/A', left, y, 242, 206);
    y = this.drawLabeledLine(doc, 'Address', data.address || 'N/A', left, y, 500);
    y = this.drawDualLine(doc, 'Receipt No', data.receipt_number || data.invoice_number || `#${data.booking_id || data.payment_id}`, 'Date of Function', this.formatDate(data.event_date), left, y, 190, 258);
    y = this.drawDualLine(doc, 'Day of Function', data.event_type || 'N/A', 'Time', this.formatTime(data.event_time), left, y, 190, 258);

    y += 8;
    y = this.drawSectionBadge(doc, 'PAYMENT SCHEDULE', left, y);

    const scheduleRows = this.buildScheduleRows(data);
    scheduleRows.forEach(([label, value]) => {
      y = this.drawMoneyLine(doc, label, value, left, y);
    });

    y += 10;
    y = this.drawSectionBadge(doc, 'TERMS & CONDITIONS', left, y);

    const terms = [
      'Booking amount is non-refundable and non-transferable.',
      'At least 50% of the total amount must be paid before the function day.',
      'Remaining balance should be cleared before or on the event day.',
      'Outside food, decor or sound arrangements require prior approval.',
      'Management is not responsible for loss or theft of personal property.',
      'Timing must be respected. Extra time may result in additional charges.',
      'Customer agrees to venue rules and payment commitments.'
    ];

    doc.fillColor('#3f4856').font('Helvetica').fontSize(8.5);
    terms.forEach((term, index) => {
      doc.text(`${index + 1}. ${term}`, left + 4, y, { width: pageWidth - 8 });
      y += 13;
    });

    y += 18;
    doc.fillColor('#1f2d44')
       .font('Helvetica-Bold')
       .fontSize(10)
       .text('I HAVE READ AND AGREED THE ABOVE TERMS & CONDITIONS.', left, y, { width: pageWidth });

    y += 36;
    this.drawSignature(doc, 'SIGNATURE\nOF BOOKING PERSON / HOST', left, y, 180);
    this.drawSignature(doc, 'MANAGEMENT', right - 180, y, 180);
  }

  drawSectionBadge(doc, title, x, y) {
    doc.roundedRect(x, y, 130, 18, 3).fill('#2e436b');
    doc.fillColor('#ffffff')
       .font('Helvetica-Bold')
       .fontSize(9)
       .text(title, x, y + 5, { width: 130, align: 'center' });
    return y + 26;
  }

  drawLabeledLine(doc, label, value, x, y, width) {
    const labelWidth = Math.min(110, Math.max(72, Math.floor(width * 0.33)));
    const valueX = x + labelWidth + 8;
    const valueWidth = Math.max(width - labelWidth - 12, 40);

    doc.fillColor('#404a59')
       .font('Helvetica')
       .fontSize(8.8)
       .text(label, x, y, { width: labelWidth, lineBreak: false });

    doc.moveTo(x, y + 13).lineTo(x + width, y + 13).stroke('#8a93a3');

    doc.fillColor('#1c2430')
       .fontSize(9)
       .text(String(value || 'N/A'), valueX, y + 1, {
         width: valueWidth,
         lineBreak: false
       });
    return y + 18;
  }

  drawDualLine(doc, leftLabel, leftValue, rightLabel, rightValue, x, y, leftWidth, rightWidth) {
    this.drawLabeledLine(doc, leftLabel, leftValue, x, y, leftWidth);
    this.drawLabeledLine(doc, rightLabel, rightValue, x + leftWidth + 18, y, rightWidth);
    return y + 18;
  }

  drawMoneyLine(doc, label, value, x, y) {
    doc.fillColor('#404a59').font('Helvetica').fontSize(8.8).text(label, x, y);
    doc.moveTo(x, y + 13).lineTo(420, y + 13).stroke('#8a93a3');
    doc.fillColor('#404a59').text('Rs.', 428, y);
    doc.moveTo(450, y + 13).lineTo(548, y + 13).stroke('#8a93a3');
    doc.fillColor('#1c2430').fontSize(9).text(value, 455, y + 1, { width: 88, align: 'right' });
    return y + 17;
  }

  drawSignature(doc, label, x, y, width) {
    doc.moveTo(x, y).lineTo(x + width, y).stroke('#6c7687');
    doc.fillColor('#606a78')
       .font('Helvetica')
       .fontSize(8)
       .text(label, x, y + 6, { width, align: 'center' });
  }

  buildScheduleRows(data) {
    const itemRows = (data.items || []).slice(0, 5).map((item) => [
      item.item_name || ITEM_TYPE_LABELS[item.item_type] || 'Service Item',
      formatCurrency(item.total_price)
    ]);

    const baseRows = itemRows.length > 0 ? itemRows : [
      ['Hall / Booking Charges', formatCurrency(data.total_amount || 0)]
    ];

    return [
      ...baseRows,
      ['Advance', formatCurrency(data.advance_amount || data.amount || 0)],
      ['Balance', formatCurrency(data.remaining_amount || 0)],
      data.amount_words ? ['Amount in Words', data.amount_words] : null
    ].filter(Boolean);
  }

  formatDate(date) {
    if (!date) return 'N/A';
    const d = new Date(date);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  formatTime(time) {
    if (!time) return 'N/A';
    const value = String(time);
    return value.length >= 5 ? value.slice(0, 5) : value;
  }

  numberToWords(num) {
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
                 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
                'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    if (num === 0) return 'Zero';

    const numStr = parseFloat(num).toFixed(2);
    const [whole, decimal] = numStr.split('.');

    const convertHundreds = (n) => {
      if (n < 100) return (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : ''));
      return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + convertHundreds(n % 100) : '');
    };

    const numParts = whole.split('').reverse().join('').match(/.{1,3}/g).reverse();
    let result = '';

    numParts.forEach((part, index) => {
      if (part !== '000') {
        result += convertHundreds(parseInt(part, 10)) + (index ? ` ${['', 'Thousand', 'Million'][index]} ` : ' ');
      }
    });

    return result.trim() + ' Rupees' + (decimal && decimal !== '00' ? ' and ' + (parseInt(decimal)) + ' Paisa' : '') + ' Only';
  }

  async getDocument(documentId, userId, role) {
    const document = await Document.findByPk(documentId);
    
    if (!document) {
      throw new AppError('Document not found', 404);
    }

    await this.assertBookingAccess(document.booking_id, userId, role);

    if (!fs.existsSync(document.document_path)) {
      throw new AppError('Document file not found', 404);
    }

    return document;
  }

  async getDocumentsByBooking(bookingId, userId, role) {
    await this.assertBookingAccess(bookingId, userId, role);

    const documents = await Document.findAll({
      where: { booking_id: bookingId },
      order: [['created_at', 'DESC']]
    });

    return documents;
  }

  async deleteDocument(documentId, userId, role) {
    const document = await Document.findByPk(documentId);

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    await this.assertBookingAccess(document.booking_id, userId, role);

    if (document.document_path && fs.existsSync(document.document_path)) {
      fs.unlinkSync(document.document_path);
    }

    await document.destroy();

    return { message: 'Document deleted successfully' };
  }
}

module.exports = new DocumentService();
