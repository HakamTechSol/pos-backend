const { sequelize } = require('../config/database');
const { User, Property, Booking, BookingItem, Payment, Upload, Document, AuditLog } = require('../models');
const { Op } = require('sequelize');

const BASE = 'http://localhost:3001/api';
const T = Date.now();
const OWNER_B_EMAIL = `ownerd.${T}@weddinghall.com`;
const OWNER_B_PASSWORD = 'ownerB12345';
const MANAGER_B_EMAIL = `managerd.${T}@weddinghall.com`;
const MANAGER_B_PASSWORD = 'managerB12345';

let failures = 0;
const results = [];
let ownerBId = null;
let managerBId = null;
let hallId = null;
let bookingId = null;
let bookingDate = null;
let freeDate = null;

function check(name, actual, expected, extra = '') {
  const ok = actual === expected;
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'} | ${name} | expected ${expected}, got ${actual}${extra ? ` | ${extra}` : ''}`);
}

async function api(pathname, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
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
    body: { email: OWNER_B_EMAIL, password: OWNER_B_PASSWORD, name: 'Owner D Test', role: 'owner' }
  });
  check('admin registers Owner B', reg.status, 201);
  ownerBId = reg.data?.data?.user?.id || null;

  const ownerB = await login(OWNER_B_EMAIL, OWNER_B_PASSWORD);

  // Setup: Owner B creates their own manager (Manager B)
  const regManagerB = await api('/auth/register', {
    method: 'POST',
    token: ownerB.token,
    body: { email: MANAGER_B_EMAIL, password: MANAGER_B_PASSWORD, name: 'Manager D Test', role: 'manager' }
  });
  check('Owner B registers Manager B', regManagerB.status, 201);
  managerBId = regManagerB.data?.data?.user?.id || null;

  const managerB = await login(MANAGER_B_EMAIL, MANAGER_B_PASSWORD);

  // Setup: Owner B creates their own hall, managed by Manager B
  const hall = await api('/halls', {
    method: 'POST',
    token: ownerB.token,
    body: { name: `ZZZ Test Hall D ${T}`, location: 'Test location', type: 'hall', capacity: 50, rent: 5000, manager_id: managerBId }
  });
  check('Owner B creates hall (managed by Manager B)', hall.status, 201);
  hallId = hall.data?.data?.id || null;

  // Setup: Owner B creates a booking on their hall (future date)
  const booked = new Date();
  booked.setDate(booked.getDate() + 30);
  bookingDate = booked.toISOString().split('T')[0];
  const free = new Date();
  free.setDate(free.getDate() + 40);
  freeDate = free.toISOString().split('T')[0];

  const booking = await api('/bookings', {
    method: 'POST',
    token: ownerB.token,
    body: {
      hall_id: hallId,
      customer_name: 'Cross Tenant Hall Test Customer',
      phone: '+92-300-0000000',
      event_date: bookingDate,
      event_start_time: '18:00',
      event_end_time: '23:59',
      guest_count: 10,
      advance_amount: 0,
      items: []
    }
  });
  check('Owner B creates booking', booking.status, 201);
  bookingId = booking.data?.data?.id || null;

  if (!ownerBId || !managerBId || !hallId || !bookingId) {
    throw new Error(`Setup incomplete (ownerBId=${ownerBId}, managerBId=${managerBId}, hallId=${hallId}, bookingId=${bookingId})`);
  }

  // --- Cross-tenant denial: foreign owners/managers cannot probe ---
  const avAsOwnerA = await api(`/halls/${hallId}/availability?date=${bookingDate}`, { token: ownerA.token });
  check('Owner A probes Owner B hall -> 403', avAsOwnerA.status, 403);

  const avAsManagerA = await api(`/halls/${hallId}/availability?date=${bookingDate}`, { token: managerA.token });
  check('Manager A probes Owner B hall -> 403', avAsManagerA.status, 403);

  const avOwnerBOnOwnerAHall = await api(`/halls/1/availability?date=${freeDate}`, { token: ownerB.token });
  check('Owner B probes Owner A hall -> 403', avOwnerBOnOwnerAHall.status, 403);

  const avManagerBOnOwnerAHall = await api(`/halls/1/availability?date=${freeDate}`, { token: managerB.token });
  check('Manager B probes Owner A hall -> 403', avManagerBOnOwnerAHall.status, 403);

  // --- Positive controls: rightful owner, rightful manager, and admin ---
  const avAsOwnerB = await api(`/halls/${hallId}/availability?date=${bookingDate}`, { token: ownerB.token });
  check('Owner B checks own hall (booked date) -> 200', avAsOwnerB.status, 200);
  check('Owner B conflict returns available=false', avAsOwnerB.data?.data?.available, false);
  check('Owner B conflict exposes existingBooking', avAsOwnerB.data?.data?.existingBooking?.id, bookingId);
  check('Owner B conflict keeps customer_name', avAsOwnerB.data?.data?.existingBooking?.customer_name, 'Cross Tenant Hall Test Customer');

  const avFreeAsOwnerB = await api(`/halls/${hallId}/availability?date=${freeDate}`, { token: ownerB.token });
  check('Owner B free date returns available=true', avFreeAsOwnerB.data?.data?.available, true);

  const avAsManagerB = await api(`/halls/${hallId}/availability?date=${bookingDate}`, { token: managerB.token });
  check('Manager B checks own managed hall -> 200', avAsManagerB.status, 200);
  check('Manager B sees conflict on booked date', avAsManagerB.data?.data?.available, false);

  const avAsAdmin = await api(`/halls/${hallId}/availability?date=${bookingDate}`, { token: admin.token });
  check('Admin checks any hall -> 200', avAsAdmin.status, 200);
  check('Admin sees conflict on booked date', avAsAdmin.data?.data?.available, false);

  const avOwnHallAsOwnerA = await api(`/halls/1/availability?date=${freeDate}`, { token: ownerA.token });
  check('Owner A checks own hall -> 200', avOwnHallAsOwnerA.status, 200);

  const avPropsRoute = await api(`/properties/${hallId}/availability?date=${bookingDate}`, { token: ownerB.token });
  check('Properties route mirrors hall route -> 200', avPropsRoute.status, 200);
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
    await AuditLog.destroy({
      where: {
        [Op.or]: [
          { entity_type: 'booking', entity_id: String(bookingId) },
          { entity_type: 'hall', entity_id: String(hallId) },
          { entity_type: 'user', entity_id: { [Op.in]: [String(ownerBId), String(managerBId)].filter(Boolean) } }
        ]
      }
    }).catch(() => {});
    if (hallId) await Property.destroy({ where: { id: hallId }, force: true }).catch(() => {});
    if (managerBId) await User.destroy({ where: { id: managerBId }, force: true }).catch(() => {});
    if (ownerBId) await User.destroy({ where: { id: ownerBId }, force: true }).catch(() => {});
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
