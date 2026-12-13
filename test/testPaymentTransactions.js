const { sequelize } = require('../config/database');
const { User, Property, Booking, BookingItem, Payment, Upload, Document, AuditLog, Notification } = require('../models');
const paymentService = require('../services/paymentService');

const BASE = 'http://localhost:3001/api';
const T = Date.now();
const OWNER_B_EMAIL = `ownerb.${T}@weddinghall.com`;
const OWNER_B_PASSWORD = 'ownerB12345';

let failures = 0;
const results = [];
let ownerBId = null;
let hallId = null;
let bookingId = null;
let paymentId = null;

function check(name, actual, expected, extra = '') {
  const ok = actual === expected;
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'} | ${name} | expected ${expected}, got ${actual}${extra ? ` | ${extra}` : ''}`);
}

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  let data = null;
  try { data = await res.json(); } catch (e) { /* non-JSON */ }
  return { status: res.status, data };
}

async function login(email, password) {
  const { status, data } = await api('/auth/login', { method: 'POST', body: { email, password } });
  if (status !== 200 || !data?.data?.token) throw new Error(`Login failed for ${email}: HTTP ${status}`);
  return data.data;
}

async function paymentCount() {
  return Payment.count({ where: { booking_id: bookingId } });
}

async function bookingState() {
  const booking = await Booking.findByPk(bookingId);
  return {
    advance: parseFloat(booking.advance_amount),
    remaining: parseFloat(booking.remaining_amount)
  };
}

async function main() {
  const admin = await login('admin@weddinghall.com', 'admin123');
  const ownerA = await login('owner@weddinghall.com', 'owner123');

  // Setup: admin creates a second owner (Owner B)
  const reg = await api('/auth/register', {
    method: 'POST',
    token: admin.token,
    body: { email: OWNER_B_EMAIL, password: OWNER_B_PASSWORD, name: 'Owner B Test', role: 'owner' }
  });
  check('admin registers Owner B', reg.status, 201);
  ownerBId = reg.data?.data?.user?.id || null;

  const ownerB = await login(OWNER_B_EMAIL, OWNER_B_PASSWORD);

  const hall = await api('/halls', {
    method: 'POST',
    token: ownerB.token,
    body: { name: `ZZZ Test Hall B ${T}`, location: 'Test location', type: 'hall', capacity: 50, rent: 5000 }
  });
  check('Owner B creates hall', hall.status, 201);
  hallId = hall.data?.data?.id || null;

  const future = new Date();
  future.setDate(future.getDate() + 30);
  const booking = await api('/bookings', {
    method: 'POST',
    token: ownerB.token,
    body: {
      hall_id: hallId,
      customer_name: 'Payment Txn Test Customer',
      phone: '+92-300-0000000',
      event_date: future.toISOString().split('T')[0],
      event_start_time: '18:00',
      event_end_time: '23:59',
      guest_count: 10,
      advance_amount: 0,
      items: []
    }
  });
  check('Owner B creates booking', booking.status, 201);
  bookingId = booking.data?.data?.id || null;

  if (!ownerBId || !hallId || !bookingId) {
    throw new Error(`Setup incomplete (ownerBId=${ownerBId}, hallId=${hallId}, bookingId=${bookingId})`);
  }

  const today = new Date().toISOString().split('T')[0];

  // --- Functional: addPayment atomically creates payment + updates balance ---
  const add = await api('/payments', {
    method: 'POST',
    token: ownerB.token,
    body: { booking_id: bookingId, amount: 1000, payment_type: 'partial', payment_method: 'cash', payment_date: today }
  });
  check('Owner B adds partial payment 1000', add.status, 201);
  paymentId = add.data?.data?.payments?.[0]?.id || null;
  check('addPayment response advance_amount', add.data?.data?.booking?.advance_amount, 1000);
  check('addPayment response remaining_amount', add.data?.data?.booking?.remaining_amount, 4000);
  check('addPayment response payment count', (add.data?.data?.payments || []).length, 1);
  if (!paymentId) throw new Error('Payment id missing from addPayment response');

  // Cross-tenant: Owner A cannot read/add/delete payments on Owner B's booking
  const foreignRead = await api(`/payments/booking/${bookingId}`, { token: ownerA.token });
  check('Owner A reads Owner B payments -> 403', foreignRead.status, 403);

  const foreignAdd = await api('/payments', {
    method: 'POST',
    token: ownerA.token,
    body: { booking_id: bookingId, amount: 100, payment_type: 'partial', payment_method: 'cash', payment_date: today }
  });
  check('Owner A adds payment to Owner B booking -> 403', foreignAdd.status, 403);

  const foreignDel = await api(`/payments/${paymentId}`, { method: 'DELETE', token: ownerA.token });
  check('Owner A deletes Owner B payment -> 403', foreignDel.status, 403);
  const countAfterForeign = await paymentCount();
  check('foreign attempts leave payment count unchanged', countAfterForeign, 1);

  // Over-balance payment is rejected AND must leave no partial state
  const overAdd = await api('/payments', {
    method: 'POST',
    token: ownerB.token,
    body: { booking_id: bookingId, amount: 9999, payment_type: 'partial', payment_method: 'cash', payment_date: today }
  });
  check('Owner B over-balance payment -> 400', overAdd.status, 400);
  const countAfterOver = await paymentCount();
  check('over-balance leaves payment count unchanged', countAfterOver, 1);
  const stateAfterOver = await bookingState();
  check('over-balance leaves advance unchanged', stateAfterOver.advance, 1000);
  check('over-balance leaves remaining unchanged', stateAfterOver.remaining, 4000);

  // --- Functional: deletePayment atomically removes payment + reverts balance ---
  const del = await api(`/payments/${paymentId}`, { method: 'DELETE', token: ownerB.token });
  check('Owner B deletes payment', del.status, 200);
  const countAfterDel = await paymentCount();
  check('payment count 0 after delete', countAfterDel, 0);
  const stateAfterDel = await bookingState();
  check('advance reverted to 0 after delete', stateAfterDel.advance, 0);
  check('remaining reverted to 5000 after delete', stateAfterDel.remaining, 5000);

  // --- Rollback: a failure after Payment.create must undo the booking.update ---
  const origNotifCreate = Notification.create;
  Notification.create = async () => { throw new Error('forced notification failure'); };
  let addRolledBack = false;
  try {
    try {
      await paymentService.addPayment(
        { booking_id: bookingId, amount: 500, payment_type: 'partial', payment_method: 'cash', payment_date: today },
        ownerBId,
        'owner'
      );
    } catch (e) {
      addRolledBack = true;
    }
  } finally {
    Notification.create = origNotifCreate;
  }
  check('forced addPayment failure rejects', addRolledBack, true);
  const countAfterRollback = await paymentCount();
  check('addPayment rollback removes payment row', countAfterRollback, 0);
  const stateAfterRollback = await bookingState();
  check('addPayment rollback restores advance', stateAfterRollback.advance, 0);
  check('addPayment rollback restores remaining', stateAfterRollback.remaining, 5000);

  // --- Rollback: a failure after payment.destroy must undo the delete ---
  const seeded = await paymentService.addPayment(
    { booking_id: bookingId, amount: 1000, payment_type: 'partial', payment_method: 'cash', payment_date: today },
    ownerBId,
    'owner'
  );
  const seededPaymentId = seeded.payments[0].id;

  const origUpdate = Booking.prototype.update;
  Booking.prototype.update = async () => { throw new Error('forced booking.update failure'); };
  let deleteRolledBack = false;
  try {
    try {
      await paymentService.deletePayment(seededPaymentId, ownerBId, 'owner');
    } catch (e) {
      deleteRolledBack = true;
    }
  } finally {
    Booking.prototype.update = origUpdate;
  }
  check('forced deletePayment failure rejects', deleteRolledBack, true);
  const stillExists = await Payment.findByPk(seededPaymentId);
  check('deletePayment rollback keeps payment row', stillExists !== null, true);
  const stateAfterDeleteRollback = await bookingState();
  check('deletePayment rollback keeps advance', stateAfterDeleteRollback.advance, 1000);
  check('deletePayment rollback keeps remaining', stateAfterDeleteRollback.remaining, 4000);
}

async function cleanup() {
  try {
    if (bookingId) {
      await Notification.destroy({ where: { user_id: ownerBId }, force: true }).catch(() => {});
      await AuditLog.destroy({
        where: {
          ...(ownerBId ? { [require('sequelize').Op.or]: [
            { entity_type: 'booking', entity_id: String(bookingId) },
            { entity_type: 'payment', entity_id: String(paymentId) },
            { user_id: ownerBId }
          ] } : {})
        },
        force: true
      }).catch(() => {});
      await BookingItem.destroy({ where: { booking_id: bookingId }, force: true }).catch(() => {});
      await Payment.destroy({ where: { booking_id: bookingId }, force: true }).catch(() => {});
      await Upload.destroy({ where: { booking_id: bookingId }, force: true }).catch(() => {});
      await Document.destroy({ where: { booking_id: bookingId }, force: true }).catch(() => {});
      await Booking.destroy({ where: { id: bookingId }, force: true }).catch(() => {});
    }
    if (hallId) {
      await Property.destroy({ where: { id: hallId }, force: true }).catch(() => {});
    }
    if (ownerBId) {
      await User.destroy({ where: { id: ownerBId }, force: true }).catch(() => {});
    }
  } catch (e) {
    console.error('Cleanup error:', e.message);
  }
}

main()
  .then(async () => {
    await cleanup();
    console.log(results.join('\n'));
    console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
    await sequelize.close();
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch(async (err) => {
    await cleanup();
    console.error('ERROR:', err.message);
    await sequelize.close();
    process.exit(1);
  });
