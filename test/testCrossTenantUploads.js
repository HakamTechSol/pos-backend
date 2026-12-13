const { sequelize } = require('../config/database');
const { User, Property, Booking, BookingItem, Payment, Upload, Document, AuditLog } = require('../models');
const { Op } = require('sequelize');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = 'http://localhost:3001/api';
const T = Date.now();
const OWNER_B_EMAIL = `ownerc.${T}@weddinghall.com`;
const OWNER_B_PASSWORD = 'ownerB12345';

let failures = 0;
const results = [];
let ownerBId = null;
let hallId = null;
let bookingId = null;
const uploadIds = [];
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-test-'));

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
  try { data = await res.json(); } catch (e) { /* non-JSON (file download) */ }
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
    body: { email: OWNER_B_EMAIL, password: OWNER_B_PASSWORD, name: 'Owner C Test', role: 'owner' }
  });
  check('admin registers Owner B', reg.status, 201);
  ownerBId = reg.data?.data?.user?.id || null;

  const ownerB = await login(OWNER_B_EMAIL, OWNER_B_PASSWORD);

  // Setup: Owner B creates their own hall
  const hall = await api('/halls', {
    method: 'POST',
    token: ownerB.token,
    body: { name: `ZZZ Test Hall C ${T}`, location: 'Test location', type: 'hall', capacity: 50, rent: 5000 }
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
      customer_name: 'Cross Tenant Upload Test',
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

  // Insert uploads with real temp files (absolute file_path so fs.existsSync works on Windows)
  const file1 = path.join(tempDir, 'agreement-test.pdf');
  const file2 = path.join(tempDir, 'cnic-test.jpg');
  const file3 = path.join(tempDir, 'orphan-test.pdf');
  fs.writeFileSync(file1, 'cross-tenant-upload-test-1');
  fs.writeFileSync(file2, 'cross-tenant-upload-test-2');
  fs.writeFileSync(file3, 'cross-tenant-upload-test-3');

  const up1 = await Upload.create({
    booking_id: bookingId,
    file_name: 'agreement-test.pdf',
    original_name: 'agreement.pdf',
    file_type: 'application/pdf',
    file_size: fs.statSync(file1).size,
    file_path: file1,
    uploaded_by: ownerBId
  });
  const up2 = await Upload.create({
    booking_id: bookingId,
    file_name: 'cnic-test.jpg',
    original_name: 'cnic.jpg',
    file_type: 'image/jpeg',
    file_size: fs.statSync(file2).size,
    file_path: file2,
    uploaded_by: ownerBId
  });
  const up3 = await Upload.create({
    booking_id: null,
    file_name: 'orphan-test.pdf',
    original_name: 'orphan.pdf',
    file_type: 'application/pdf',
    file_size: fs.statSync(file3).size,
    file_path: file3,
    uploaded_by: ownerBId
  });
  uploadIds.push(up1.id, up2.id, up3.id);

  // --- Cross-tenant denial: Owner A / Manager A vs Owner B's uploads ---
  const listAsA = await api(`/uploads/booking/${bookingId}`, { token: ownerA.token });
  check('Owner A lists Owner B booking uploads -> 403', listAsA.status, 403);

  const dlAsA = await api(`/uploads/${up1.id}/download`, { token: ownerA.token });
  check('Owner A downloads Owner B upload -> 403', dlAsA.status, 403);

  const delAsA = await api(`/uploads/${up1.id}`, { method: 'DELETE', token: ownerA.token });
  check('Owner A deletes Owner B upload -> 403', delAsA.status, 403);

  const listAsM = await api(`/uploads/booking/${bookingId}`, { token: managerA.token });
  check('Manager A lists Owner B booking uploads -> 403', listAsM.status, 403);

  const delAsM = await api(`/uploads/${up1.id}`, { method: 'DELETE', token: managerA.token });
  check('Manager A deletes Owner B upload -> 403', delAsM.status, 403);

  // Tenant-less upload is unreachable for non-admins
  const dlNullAsB = await api(`/uploads/${up3.id}/download`, { token: ownerB.token });
  check('Owner B downloads tenant-less upload -> 403', dlNullAsB.status, 403);

  const delNullAsB = await api(`/uploads/${up3.id}`, { method: 'DELETE', token: ownerB.token });
  check('Owner B deletes tenant-less upload -> 403', delNullAsB.status, 403);

  // --- Positive controls: rightful owner and admin ---
  const listAsB = await api(`/uploads/booking/${bookingId}`, { token: ownerB.token });
  const idsAsB = (listAsB.data?.data || []).map((u) => u.id);
  check('Owner B lists own booking uploads -> 200', listAsB.status, 200);
  check('Owner B list contains uploads', idsAsB.includes(up1.id) && idsAsB.includes(up2.id), true);

  const dlAsB = await api(`/uploads/${up1.id}/download`, { token: ownerB.token });
  check('Owner B downloads own upload -> 200', dlAsB.status, 200);

  const listAsAdmin = await api(`/uploads/booking/${bookingId}`, { token: admin.token });
  check('Admin lists any booking uploads -> 200', listAsAdmin.status, 200);

  const dlAsAdmin = await api(`/uploads/${up2.id}/download`, { token: admin.token });
  check('Admin downloads any upload -> 200', dlAsAdmin.status, 200);

  const dlNullAsAdmin = await api(`/uploads/${up3.id}/download`, { token: admin.token });
  check('Admin downloads tenant-less upload -> 200', dlNullAsAdmin.status, 200);

  // Admin is read/download-only: cannot delete uploads
  const delAsAdmin = await api(`/uploads/${up2.id}`, { method: 'DELETE', token: admin.token });
  check('Admin deletes upload -> 403', delAsAdmin.status, 403);

  const delNullAsAdmin = await api(`/uploads/${up3.id}`, { method: 'DELETE', token: admin.token });
  check('Admin deletes tenant-less upload -> 403', delNullAsAdmin.status, 403);

  // Rightful owner can delete
  const delAsB = await api(`/uploads/${up1.id}`, { method: 'DELETE', token: ownerB.token });
  check('Owner B deletes own upload -> 200', delAsB.status, 200);
}

async function cleanup() {
  try {
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (e) { /* already gone */ }
    if (uploadIds.length) {
      await Upload.destroy({ where: { id: { [Op.in]: uploadIds } }, force: true }).catch(() => {});
    }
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
          { entity_type: 'user', entity_id: String(ownerBId) }
        ]
      }
    }).catch(() => {});
    if (hallId) await Property.destroy({ where: { id: hallId }, force: true }).catch(() => {});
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
