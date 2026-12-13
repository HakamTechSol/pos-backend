const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const { User, Property, Booking, Staff, Payment, AuditLog } = require('../models');

const BASE = 'http://localhost:3001/api';
const T = Date.now();
const OWNER_B_EMAIL = `owneraudit.${T}@weddinghall.com`;
const OWNER_B_PASSWORD = 'ownerB12345';
const MANAGER_B_EMAIL = `manageraudit.${T}@weddinghall.com`;
const MANAGER_B_PASSWORD = 'managerB12345';
const FAKE_BOOKING_LOGS = 30;

let failures = 0;
const results = [];
let ownerBId = null;
let managerBId = null;
let hallBId = null;
let staffBId = null;
let bookingBId = null;
let paymentBId = null;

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
  const managerAId = managerA.user.id;
  const ownerAId = ownerA.user.id;

  // Setup: tenant B (Owner B + Manager B + Hall B + staff + booking)
  const regOwnerB = await api('/auth/register', {
    method: 'POST', token: admin.token,
    body: { email: OWNER_B_EMAIL, password: OWNER_B_PASSWORD, name: 'Owner B Audit', role: 'owner' }
  });
  check('admin registers Owner B', regOwnerB.status, 201);
  ownerBId = regOwnerB.data?.data?.user?.id || null;
  const ownerB = await login(OWNER_B_EMAIL, OWNER_B_PASSWORD);

  const regManagerB = await api('/auth/register', {
    method: 'POST', token: ownerB.token,
    body: { email: MANAGER_B_EMAIL, password: MANAGER_B_PASSWORD, name: 'Manager B Audit', role: 'manager' }
  });
  check('Owner B registers Manager B', regManagerB.status, 201);
  managerBId = regManagerB.data?.data?.user?.id || null;
  const managerB = await login(MANAGER_B_EMAIL, MANAGER_B_PASSWORD);

  const hallB = await api('/halls', {
    method: 'POST', token: ownerB.token,
    body: { name: `ZZZ Audit Hall B ${T}`, location: 'Test', type: 'hall', capacity: 50, rent: 5000, manager_id: managerBId }
  });
  check('Owner B creates hall', hallB.status, 201);
  hallBId = hallB.data?.data?.id || null;

  const staffB = await api('/staff', {
    method: 'POST', token: ownerB.token,
    body: {
      name: 'Audit Staff B', age: 30, cnic: `AUDITCNIC-${T}`, joining_date: '2026-01-01',
      phone: '+92-300-1234567', salary: 20000, staff_type: 'waiter', assigned_hall_id: hallBId
    }
  });
  check('Owner B creates staff', staffB.status, 201);
  staffBId = staffB.data?.data?.id || null;

  const future = new Date();
  future.setDate(future.getDate() + 30);
  const bookingB = await api('/bookings', {
    method: 'POST', token: ownerB.token,
    body: {
      hall_id: hallBId, customer_name: 'Audit Customer', phone: '+92-300-7654321',
      event_date: future.toISOString().split('T')[0], event_start_time: '18:00',
      event_end_time: '23:59', guest_count: 10, advance_amount: 0, items: []
    }
  });
  check('Owner B creates booking', bookingB.status, 201);
  bookingBId = bookingB.data?.data?.id || null;

  // Direct setup: a payment tied to the booking + its audit log
  const payment = await Payment.create({
    booking_id: bookingBId, amount: 1000, payment_type: 'advance',
    payment_method: 'cash', payment_date: '2026-08-01', created_by: ownerBId
  });
  paymentBId = payment.id;
  await AuditLog.create({
    user_id: ownerBId, action: 'create', entity_type: 'payment',
    entity_id: String(paymentBId), new_value: { amount: 1000 }
  });

  // Direct setup: enough booking-entity logs to prove stats aggregate the FULL dataset
  for (let i = 0; i < FAKE_BOOKING_LOGS; i++) {
    await AuditLog.create({
      user_id: ownerBId, action: 'create', entity_type: 'booking',
      entity_id: String(bookingBId), new_value: { seq: i }
    });
  }

  if (!ownerBId || !managerBId || !hallBId || !staffBId || !bookingBId || !paymentBId) {
    throw new Error(`Setup incomplete (${ownerBId},${managerBId},${hallBId},${staffBId},${bookingBId},${paymentBId})`);
  }

  const sid = String(bookingBId);
  const sOwnerB = String(ownerBId);
  const sManagerB = String(managerBId);

  // --- List scoping ---
  const ownerABookings = await api('/audit-logs?entity_type=booking&limit=500', { token: ownerA.token });
  const ownerABookingIds = (ownerABookings.data?.data || []).map((l) => l.entity_id);
  check('Owner A booking logs exclude Owner B booking', ownerABookingIds.includes(sid), false);

  const ownerAUsers = await api('/audit-logs?entity_type=user&limit=500', { token: ownerA.token });
  const ownerAUserRows = ownerAUsers.data?.data || [];
  check('Owner A sees Manager A login', ownerAUserRows.some((l) => l.entity_id === String(managerAId) && l.action === 'login'), true);
  check('Owner A does NOT see own login', ownerAUserRows.some((l) => l.entity_id === String(ownerAId) && l.action === 'login'), false);

  const ownerBUsers = await api('/audit-logs?entity_type=user&limit=500', { token: ownerB.token });
  const ownerBUserRows = ownerBUsers.data?.data || [];
  check('Owner B sees Manager B login (user_id=manager)', ownerBUserRows.some((l) => l.user_id === managerBId && l.action === 'login'), true);
  check('Owner B does NOT see own login', ownerBUserRows.some((l) => l.entity_id === sOwnerB && l.action === 'login'), false);

  const ownerBBookings = await api('/audit-logs?entity_type=booking&limit=500', { token: ownerB.token });
  const ownerBBookingRows = (ownerBBookings.data?.data || []).filter((l) => l.entity_id === sid);
  check('Owner B sees all booking logs for own booking', ownerBBookingRows.length >= FAKE_BOOKING_LOGS, true, `count=${ownerBBookingRows.length}`);

  const ownerAPayments = await api('/audit-logs?entity_type=payment&limit=500', { token: ownerA.token });
  const ownerAPaymentIds = (ownerAPayments.data?.data || []).map((l) => l.entity_id);
  check('Owner A payment logs exclude Owner B payment', ownerAPaymentIds.includes(String(paymentBId)), false);
  const ownerBPayments = await api('/audit-logs?entity_type=payment&limit=500', { token: ownerB.token });
  const ownerBPaymentIds = (ownerBPayments.data?.data || []).map((l) => l.entity_id);
  check('Owner B sees own payment log', ownerBPaymentIds.includes(String(paymentBId)), true);

  const managerBLogs = await api('/audit-logs?limit=500', { token: managerB.token });
  const managerBRows = managerBLogs.data?.data || [];
  check('Manager B sees zero user-entity logs (strict hall-tied)', managerBRows.some((l) => l.entity_type === 'user'), false);
  const managerBBookingCount = managerBRows.filter((l) => l.entity_type === 'booking' && l.entity_id === sid).length;
  check('Manager B sees hall-tied booking logs', managerBBookingCount >= FAKE_BOOKING_LOGS, true, `count=${managerBBookingCount}`);

  const adminUsers = await api('/audit-logs?entity_type=user&limit=500', { token: admin.token });
  const adminUserRows = adminUsers.data?.data || [];
  check('Admin sees Owner B own login (unscoped)', adminUserRows.some((l) => l.entity_id === sOwnerB && l.action === 'login'), true);

  // --- getByUser ---
  const byUserOwnMgr = await api(`/audit-logs/user/${managerAId}?limit=500`, { token: ownerA.token });
  check('Owner A getByUser(own manager) returns logs', (byUserOwnMgr.data?.data || []).length > 0, true);
  const byUserForeign = await api(`/audit-logs/user/${managerBId}?limit=500`, { token: ownerA.token });
  check('Owner A getByUser(foreign manager) empty', (byUserForeign.data?.data || []).length, 0);
  const byUserAdmin = await api(`/audit-logs/user/${ownerBId}?limit=500`, { token: admin.token });
  check('Admin getByUser(owner B) returns their login', (byUserAdmin.data?.data || []).some((l) => l.entity_type === 'user' && l.action === 'login'), true);

  // --- getByEntity ---
  const entityAsA = await api(`/audit-logs/entity/booking/${bookingBId}`, { token: ownerA.token });
  check('Owner A getByEntity(foreign booking) empty', (entityAsA.data?.data || []).length, 0);
  const entityAsB = await api(`/audit-logs/entity/booking/${bookingBId}`, { token: ownerB.token });
  check('Owner B getByEntity(own booking) >= 30 logs', (entityAsB.data?.data || []).length >= FAKE_BOOKING_LOGS, true, `count=${(entityAsB.data?.data || []).length}`);
  const entityAsAdmin = await api(`/audit-logs/entity/booking/${bookingBId}`, { token: admin.token });
  check('Admin getByEntity(booking) >= 30 logs', (entityAsAdmin.data?.data || []).length >= FAKE_BOOKING_LOGS, true, `count=${(entityAsAdmin.data?.data || []).length}`);

  // --- Stats: must aggregate the FULL scoped dataset, not 20 rows ---
  const statsOwnerB = await api('/audit-logs/stats?days=365', { token: ownerB.token });
  const sb = statsOwnerB.data?.data || {};
  check('Owner B stats total > 30 (not capped at 20)', sb.total_activities > FAKE_BOOKING_LOGS, true, `total=${sb.total_activities}`);
  const breakdownSum = Object.values(sb.action_breakdown || {}).reduce((a, b) => a + Number(b), 0);
  check('Owner B action_breakdown sums to total', breakdownSum === sb.total_activities, true, `sum=${breakdownSum}, total=${sb.total_activities}`);

  const statsManagerB = await api('/audit-logs/stats?days=365', { token: managerB.token });
  check('Manager B stats total > 30 (hall-tied)', (statsManagerB.data?.data || {}).total_activities > FAKE_BOOKING_LOGS, true);

  const statsAdmin = await api('/audit-logs/stats?days=365', { token: admin.token });
  check('Admin stats total > Owner B total (superset)', (statsAdmin.data?.data || {}).total_activities > sb.total_activities, true);

  const statsOwnerABookings = await api('/audit-logs/stats?days=365&entity_type=booking', { token: ownerA.token });
  check('Owner A booking stats exclude foreign fakes (< 30)', (statsOwnerABookings.data?.data || {}).total_activities < FAKE_BOOKING_LOGS, true);
}

async function cleanup() {
  try {
    const ids = {
      booking: String(bookingBId),
      hall: String(hallBId),
      staff: String(staffBId),
      payment: String(paymentBId),
      user: [String(ownerBId), String(managerBId)]
    };
    await AuditLog.destroy({
      where: {
        [Op.or]: [
          { entity_type: 'booking', entity_id: ids.booking },
          { entity_type: 'hall', entity_id: ids.hall },
          { entity_type: 'staff', entity_id: ids.staff },
          { entity_type: 'payment', entity_id: ids.payment },
          { entity_type: 'user', entity_id: { [Op.in]: ids.user } },
          { user_id: { [Op.in]: ids.user } }
        ]
      }
    }).catch(() => {});
    if (paymentBId) await Payment.destroy({ where: { id: paymentBId }, force: true }).catch(() => {});
    if (bookingBId) await Booking.destroy({ where: { id: bookingBId }, force: true }).catch(() => {});
    if (staffBId) await Staff.destroy({ where: { id: staffBId }, force: true }).catch(() => {});
    if (hallBId) await Property.destroy({ where: { id: hallBId }, force: true }).catch(() => {});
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
