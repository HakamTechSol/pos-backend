const { sequelize } = require('../config/database');
const { Booking, BookingItem, Payment, Upload, Document, Hall } = require('../models');

const BASE = 'http://localhost:3001/api';
const T = Date.now();

let failures = 0;
const results = [];
let hallId = null;
let bookingId = null;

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

async function main() {
  const ownerA = await login('owner@weddinghall.com', 'owner123');

  const now = new Date();
  const today = now.toISOString().split('T')[0];
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  // Setup: Owner A creates a hall + booking in the current month
  const hall = await api('/halls', {
    method: 'POST',
    token: ownerA.token,
    body: { name: `ZZZ Report Hall ${T}`, location: 'Test location', type: 'hall', capacity: 50, rent: 5000 }
  });
  check('Owner A creates hall', hall.status, 201);
  hallId = hall.data?.data?.id || null;

  const booking = await api('/bookings', {
    method: 'POST',
    token: ownerA.token,
    body: {
      hall_id: hallId,
      customer_name: 'Report Filter Test',
      phone: '+92-300-0000000',
      event_date: today,
      event_start_time: '18:00',
      event_end_time: '23:59',
      guest_count: 10,
      advance_amount: 0,
      items: []
    }
  });
  check('Owner A creates booking', booking.status, 201);
  bookingId = booking.data?.data?.id || null;
  if (!hallId || !bookingId) throw new Error('Setup incomplete');

  // Both reports BEFORE the hall is soft-deleted
  const monthlyBefore = await api(`/reports/monthly-summary?month=${month}&year=${year}`, { token: ownerA.token });
  const countBefore = monthlyBefore.data?.data?.[0]?.booking_count;
  check('monthly report returns before-count', typeof countBefore, 'number');

  const revenueBefore = await api(`/reports/revenue?month=${month}&year=${year}`, { token: ownerA.token });
  const idsBefore = (revenueBefore.data?.data?.bookings || []).map((b) => b.id);
  check('revenue report includes booking before soft-delete', idsBefore.includes(bookingId), true);

  // Soft-delete the hall
  await Hall.destroy({ where: { id: hallId } });

  // Both reports AFTER the hall is soft-deleted
  const monthlyAfter = await api(`/reports/monthly-summary?month=${month}&year=${year}`, { token: ownerA.token });
  const countAfter = monthlyAfter.data?.data?.[0]?.booking_count;
  check('monthly report drops count after hall soft-delete', countAfter, countBefore - 1,
    `before=${countBefore}, after=${countAfter}`);

  const revenueAfter = await api(`/reports/revenue?month=${month}&year=${year}`, { token: ownerA.token });
  const idsAfter = (revenueAfter.data?.data?.bookings || []).map((b) => b.id);
  check('revenue report excludes booking after soft-delete', idsAfter.includes(bookingId), false);
}

async function cleanup() {
  try {
    if (bookingId) {
      await BookingItem.destroy({ where: { booking_id: bookingId }, force: true }).catch(() => {});
      await Payment.destroy({ where: { booking_id: bookingId }, force: true }).catch(() => {});
      await Upload.destroy({ where: { booking_id: bookingId }, force: true }).catch(() => {});
      await Document.destroy({ where: { booking_id: bookingId }, force: true }).catch(() => {});
      await Booking.destroy({ where: { id: bookingId }, force: true }).catch(() => {});
    }
    if (hallId) {
      await Hall.destroy({ where: { id: hallId }, force: true }).catch(() => {});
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
