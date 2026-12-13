const { sequelize } = require('../config/database');
const { User, Property, Booking, BookingItem, Payment, Upload, Document, Setting } = require('../models');
const bookingService = require('../services/bookingService');

const BASE = 'http://localhost:3001/api';
const T = Date.now();
const OWNER_B_EMAIL = `ownerb.${T}@weddinghall.com`;
const OWNER_B_PASSWORD = 'ownerB12345';

let failures = 0;
const results = [];
let ownerBId = null;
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

function futureDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

async function setBuffer(minutes) {
  await Setting.upsert({ key: 'buffer_time_minutes', value: String(minutes) });
}

async function probeConflict(bookingId, hallId, date, start, end) {
  try {
    await bookingService.validateBufferConflict(bookingId, hallId, date, start, end, null);
    return { threw: false, message: null };
  } catch (e) {
    return { threw: true, message: e.message };
  }
}

async function main() {
  const admin = await login('admin@weddinghall.com', 'admin123');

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

  if (!ownerBId || !hallId) {
    throw new Error(`Setup incomplete (ownerBId=${ownerBId}, hallId=${hallId})`);
  }

  const date = futureDate(30);

  // Regression: with buffer enabled and no same-date bookings, create still succeeds
  await setBuffer(120);
  const booking = await api('/bookings', {
    method: 'POST',
    token: ownerB.token,
    body: {
      hall_id: hallId,
      customer_name: 'Buffer Test Customer',
      phone: '+92-300-0000000',
      event_date: date,
      event_start_time: '13:00',
      event_end_time: '17:00',
      guest_count: 10,
      advance_amount: 0,
      items: []
    }
  });
  check('booking created with buffer enabled (no conflict)', booking.status, 201);
  bookingId = booking.data?.data?.id || null;
  if (!bookingId) throw new Error('Booking id missing');

  // Update with buffer enabled: same booking, still no conflict
  const upd = await api(`/bookings/${bookingId}`, {
    method: 'PUT',
    token: ownerB.token,
    body: { customer_name: 'Buffer Test Renamed' }
  });
  check('booking update ok with buffer enabled (no conflict)', upd.status, 200);

  // --- Unit: buffer gap check via monkeypatched Booking.findAll ---
  const origFindAll = Booking.findAll;
  const date2 = futureDate(31);

  // Scenario A: earlier booking 13:00-17:00; proposed start 18:00 (gap 60min < 120) -> earliest start 19:00
  Booking.findAll = async () => [
    { id: 999001, event_start_time: '13:00', event_end_time: '17:00' }
  ];
  await setBuffer(120);
  let r = await probeConflict(null, hallId, date2, '18:00', '20:00');
  check('too-close-after throws', r.threw, true);
  check('error includes next available start 19:00', r.message?.includes('19:00'), true, r.message || '');
  check('error mentions booking id', r.message?.includes('999001'), true, r.message || '');

  // Scenario B: exact buffer gap (start 19:00 after 17:00 end + 120) -> allowed
  r = await probeConflict(null, hallId, date2, '19:00', '22:00');
  check('exact buffer gap is allowed', r.threw, false, r.message || '');

  // Scenario C: proposed end too close to a later booking start (19:00) -> latest allowed end 17:00
  Booking.findAll = async () => [
    { id: 999002, event_start_time: '19:00', event_end_time: '22:00' }
  ];
  r = await probeConflict(null, hallId, date2, '13:00', '17:30');
  check('too-close-before throws', r.threw, true);
  check('error includes latest allowed end 17:00', r.message?.includes('17:00'), true, r.message || '');

  // Scenario D: buffer disabled (0) -> no check, no throw
  await setBuffer(0);
  r = await probeConflict(null, hallId, date2, '18:00', '20:00');
  check('buffer 0 disables the check', r.threw, false, r.message || '');

  Booking.findAll = origFindAll;
}

async function cleanup() {
  try {
    await Setting.destroy({ where: { key: 'buffer_time_minutes' }, force: true }).catch(() => {});
    if (bookingId) {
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
