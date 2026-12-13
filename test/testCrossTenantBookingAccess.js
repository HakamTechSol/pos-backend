const { sequelize } = require('../config/database');
const { User, Property, Booking, BookingItem, Payment, Upload, Document } = require('../models');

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

async function main() {
  const admin = await login('admin@weddinghall.com', 'admin123');
  const ownerA = await login('owner@weddinghall.com', 'owner123');
  const managerA = await login('manager@weddinghall.com', 'manager123');

  // Setup: admin creates a second owner (Owner B)
  const reg = await api('/auth/register', {
    method: 'POST',
    token: admin.token,
    body: { email: OWNER_B_EMAIL, password: OWNER_B_PASSWORD, name: 'Owner B Test', role: 'owner' }
  });
  check('admin registers Owner B', reg.status, 201);
  ownerBId = reg.data?.data?.user?.id || null;

  const ownerB = await login(OWNER_B_EMAIL, OWNER_B_PASSWORD);

  // Setup: Owner B creates their own hall
  const hall = await api('/halls', {
    method: 'POST',
    token: ownerB.token,
    body: { name: `ZZZ Test Hall B ${T}`, location: 'Test location', type: 'hall', capacity: 50, rent: 5000 }
  });
  check('Owner B creates hall', hall.status, 201);
  hallId = hall.data?.data?.id || null;

  // Setup: Owner B creates a booking on their hall (future date)
  const future = new Date();
  future.setDate(future.getDate() + 30);
  const booking = await api('/bookings', {
    method: 'POST',
    token: ownerB.token,
    body: {
      hall_id: hallId,
      customer_name: 'Cross Tenant Test Customer',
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

  // --- The core trace: Owner A requests Owner B's booking by ID ---
  const readAsA = await api(`/bookings/${bookingId}`, { token: ownerA.token });
  check('Owner A reads Owner B booking -> 403', readAsA.status, 403);

  const updateAsA = await api(`/bookings/${bookingId}`, { method: 'PUT', token: ownerA.token, body: { customer_name: 'Hacked Name' } });
  check('Owner A updates Owner B booking -> 403', updateAsA.status, 403);

  const cancelAsA = await api(`/bookings/${bookingId}/cancel`, { method: 'POST', token: ownerA.token, body: {} });
  check('Owner A cancels Owner B booking -> 403', cancelAsA.status, 403);

  const completeAsA = await api(`/bookings/${bookingId}/complete`, { method: 'POST', token: ownerA.token, body: {} });
  check('Owner A completes Owner B booking -> 403', completeAsA.status, 403);

  const readAsM = await api(`/bookings/${bookingId}`, { token: managerA.token });
  check('Owner A manager reads Owner B booking -> 403', readAsM.status, 403);

  // Positive controls: the rightful owner and admin can still read
  const readAsB = await api(`/bookings/${bookingId}`, { token: ownerB.token });
  check('Owner B reads own booking -> 200', readAsB.status, 200);

  const readAsAdmin = await api(`/bookings/${bookingId}`, { token: admin.token });
  check('Admin reads any booking -> 200', readAsAdmin.status, 200);

  // Admin is read-only: cannot create/update/complete/cancel bookings
  const createAsAdmin = await api('/bookings', {
    method: 'POST',
    token: admin.token,
    body: {
      hall_id: hallId,
      customer_name: 'Admin Attempt',
      phone: '+92-300-0000001',
      event_date: future.toISOString().split('T')[0],
      event_start_time: '18:00',
      event_end_time: '23:59',
      guest_count: 10,
      advance_amount: 0,
      items: []
    }
  });
  check('Admin creates booking -> 403', createAsAdmin.status, 403);

  const updateAsAdmin = await api(`/bookings/${bookingId}`, { method: 'PUT', token: admin.token, body: { customer_name: 'Admin Rename' } });
  check('Admin updates booking -> 403', updateAsAdmin.status, 403);

  const completeAsAdmin = await api(`/bookings/${bookingId}/complete`, { method: 'POST', token: admin.token, body: {} });
  check('Admin completes booking -> 403', completeAsAdmin.status, 403);

  const cancelAsAdmin = await api(`/bookings/${bookingId}/cancel`, { method: 'POST', token: admin.token, body: {} });
  check('Admin cancels booking -> 403', cancelAsAdmin.status, 403);

  // List scoping must also hide Owner B's booking from Owner A
  const listAsA = await api('/bookings?limit=100', { token: ownerA.token });
  const idsAsA = (listAsA.data?.data?.bookings || []).map((b) => b.id);
  check('Owner A booking list excludes Owner B booking', idsAsA.includes(bookingId), false);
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
