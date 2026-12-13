const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const { User, Property, Staff, AuditLog } = require('../models');

const BASE = 'http://localhost:3001/api';
const T = Date.now();
const OWNER_B_EMAIL = `ownerbstaff.${T}@weddinghall.com`;
const OWNER_B_PASSWORD = 'ownerB12345';
const MANAGER_B_EMAIL = `managerbstaff.${T}@weddinghall.com`;
const MANAGER_B_PASSWORD = 'managerB12345';

let failures = 0;
const results = [];
let ownerBId = null;
let managerBId = null;
let hallBId = null;
let staffBId = null;
let ownerAStaffId = null;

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
  const regOwnerB = await api('/auth/register', {
    method: 'POST',
    token: admin.token,
    body: { email: OWNER_B_EMAIL, password: OWNER_B_PASSWORD, name: 'Owner B Staff Test', role: 'owner' }
  });
  check('admin registers Owner B', regOwnerB.status, 201);
  ownerBId = regOwnerB.data?.data?.user?.id || null;

  const ownerB = await login(OWNER_B_EMAIL, OWNER_B_PASSWORD);

  // Setup: Owner B creates their own manager (Manager B)
  const regManagerB = await api('/auth/register', {
    method: 'POST',
    token: ownerB.token,
    body: { email: MANAGER_B_EMAIL, password: MANAGER_B_PASSWORD, name: 'Manager B Staff Test', role: 'manager' }
  });
  check('Owner B registers Manager B', regManagerB.status, 201);
  managerBId = regManagerB.data?.data?.user?.id || null;

  const managerB = await login(MANAGER_B_EMAIL, MANAGER_B_PASSWORD);

  // Setup: Owner B creates their hall, managed by Manager B
  const hallB = await api('/halls', {
    method: 'POST',
    token: ownerB.token,
    body: { name: `ZZZ Test Hall B Staff ${T}`, location: 'Test location', type: 'hall', capacity: 50, rent: 5000, manager_id: managerBId }
  });
  check('Owner B creates hall (managed by Manager B)', hallB.status, 201);
  hallBId = hallB.data?.data?.id || null;

  // Setup: Owner B creates staff assigned to their hall
  const staffB = await api('/staff', {
    method: 'POST',
    token: ownerB.token,
    body: {
      name: 'Cross Tenant Staff B',
      age: 30,
      cnic: `CNICB-${T}`,
      joining_date: '2026-01-01',
      phone: '+92-300-1111111',
      salary: 25000,
      staff_type: 'waiter',
      assigned_hall_id: hallBId
    }
  });
  check('Owner B creates staff on own hall', staffB.status, 201);
  staffBId = staffB.data?.data?.id || null;

  if (!ownerBId || !managerBId || !hallBId || !staffBId) {
    throw new Error(`Setup incomplete (ownerBId=${ownerBId}, managerBId=${managerBId}, hallBId=${hallBId}, staffBId=${staffBId})`);
  }

  // --- Cross-tenant denial: Owner A and Manager A must NOT touch Owner B's staff ---
  const readAsOwnerA = await api(`/staff/${staffBId}`, { token: ownerA.token });
  check('Owner A reads Owner B staff -> 403', readAsOwnerA.status, 403);

  const readAsManagerA = await api(`/staff/${staffBId}`, { token: managerA.token });
  check('Manager A reads Owner B staff -> 403', readAsManagerA.status, 403);

  const updateAsOwnerA = await api(`/staff/${staffBId}`, { method: 'PUT', token: ownerA.token, body: { phone: '+92-999-0000000' } });
  check('Owner A updates Owner B staff -> 403', updateAsOwnerA.status, 403);

  const updateAsManagerA = await api(`/staff/${staffBId}`, { method: 'PUT', token: managerA.token, body: { phone: '+92-999-0000000' } });
  check('Manager A updates Owner B staff -> 403', updateAsManagerA.status, 403);

  const toggleAsOwnerA = await api(`/staff/${staffBId}/toggle-status`, { method: 'PUT', token: ownerA.token });
  check('Owner A toggles Owner B staff -> 403', toggleAsOwnerA.status, 403);

  const toggleAsManagerA = await api(`/staff/${staffBId}/toggle-status`, { method: 'PUT', token: managerA.token });
  check('Manager A toggles Owner B staff -> 403', toggleAsManagerA.status, 403);

  const deleteAsOwnerA = await api(`/staff/${staffBId}`, { method: 'DELETE', token: ownerA.token });
  check('Owner A deletes Owner B staff -> 403', deleteAsOwnerA.status, 403);

  const deleteAsManagerA = await api(`/staff/${staffBId}`, { method: 'DELETE', token: managerA.token });
  check('Manager A deletes Owner B staff -> 403', deleteAsManagerA.status, 403);

  // Owner A / Manager A cannot assign staff to Owner B's hall
  const createIntoForeignHallA = await api('/staff', {
    method: 'POST',
    token: ownerA.token,
    body: {
      name: 'Hack Staff A',
      age: 30,
      cnic: `CNICHACKA-${T}`,
      joining_date: '2026-01-01',
      phone: '+92-300-9999999',
      salary: 10000,
      staff_type: 'cleaner',
      assigned_hall_id: hallBId
    }
  });
  check('Owner A creates staff in Owner B hall -> 404', createIntoForeignHallA.status, 404);

  const createIntoForeignHallM = await api('/staff', {
    method: 'POST',
    token: managerA.token,
    body: {
      name: 'Hack Staff M',
      age: 30,
      cnic: `CNICHACKM-${T}`,
      joining_date: '2026-01-01',
      phone: '+92-300-8888888',
      salary: 10000,
      staff_type: 'cleaner',
      assigned_hall_id: hallBId
    }
  });
  check('Manager A creates staff in Owner B hall -> 404', createIntoForeignHallM.status, 404);

  // List scoping: Owner B's staff is hidden from Owner A and Manager A
  const listAsOwnerA = await api('/staff?limit=100', { token: ownerA.token });
  const idsAsOwnerA = (listAsOwnerA.data?.data || []).map((s) => s.id);
  check('Owner A staff list excludes Owner B staff', idsAsOwnerA.includes(staffBId), false);

  const listAsManagerA = await api('/staff?limit=100', { token: managerA.token });
  const idsAsManagerA = (listAsManagerA.data?.data || []).map((s) => s.id);
  check('Manager A staff list excludes Owner B staff', idsAsManagerA.includes(staffBId), false);

  // --- Positive controls: rightful owner, rightful manager, and admin ---
  const readAsOwnerB = await api(`/staff/${staffBId}`, { token: ownerB.token });
  check('Owner B reads own staff -> 200', readAsOwnerB.status, 200);

  const readAsManagerB = await api(`/staff/${staffBId}`, { token: managerB.token });
  check('Manager B reads own hall staff -> 200', readAsManagerB.status, 200);

  const readAsAdmin = await api(`/staff/${staffBId}`, { token: admin.token });
  check('Admin reads any staff -> 200', readAsAdmin.status, 200);

  const updateAsManagerB = await api(`/staff/${staffBId}`, { method: 'PUT', token: managerB.token, body: { phone: '+92-300-2222222' } });
  check('Manager B updates own hall staff -> 200', updateAsManagerB.status, 200);

  const toggleAsManagerB = await api(`/staff/${staffBId}/toggle-status`, { method: 'PUT', token: managerB.token });
  check('Manager B toggles own hall staff -> 200', toggleAsManagerB.status, 200);
  const toggleBackAsManagerB = await api(`/staff/${staffBId}/toggle-status`, { method: 'PUT', token: managerB.token });
  check('Manager B toggles own hall staff back -> 200', toggleBackAsManagerB.status, 200);

  const listAsManagerB = await api('/staff?limit=100', { token: managerB.token });
  const idsAsManagerB = (listAsManagerB.data?.data || []).map((s) => s.id);
  check('Manager B staff list includes own staff', idsAsManagerB.includes(staffBId), true);

  // Owner A can still create staff on their own hall (no regression)
  const ownerAStaff = await api('/staff', {
    method: 'POST',
    token: ownerA.token,
    body: {
      name: 'Owner A Own Staff',
      age: 28,
      cnic: `CNICA-${T}`,
      joining_date: '2026-01-01',
      phone: '+92-300-3333333',
      salary: 15000,
      staff_type: 'security',
      assigned_hall_id: 1
    }
  });
  check('Owner A creates staff on own hall -> 201', ownerAStaff.status, 201);
  ownerAStaffId = ownerAStaff.data?.data?.id || null;

  // --- Soft delete + restore flow with tenant checks ---
  const deleteAsOwnerB = await api(`/staff/${staffBId}`, { method: 'DELETE', token: ownerB.token });
  check('Owner B deletes own staff -> 200', deleteAsOwnerB.status, 200);

  const restoreAsOwnerA = await api(`/staff/${staffBId}/restore`, { method: 'PUT', token: ownerA.token });
  check('Owner A restores Owner B staff -> 403', restoreAsOwnerA.status, 403);

  const restoreAsManagerA = await api(`/staff/${staffBId}/restore`, { method: 'PUT', token: managerA.token });
  check('Manager A restores Owner B staff -> 403', restoreAsManagerA.status, 403);

  const restoreAsManagerB = await api(`/staff/${staffBId}/restore`, { method: 'PUT', token: managerB.token });
  check('Manager B restores own hall staff -> 200', restoreAsManagerB.status, 200);
}

async function cleanup() {
  try {
    if (staffBId) await Staff.destroy({ where: { id: staffBId }, force: true }).catch(() => {});
    if (ownerAStaffId) await Staff.destroy({ where: { id: ownerAStaffId }, force: true }).catch(() => {});
    await AuditLog.destroy({
      where: {
        [Op.or]: [
          { entity_type: 'staff', entity_id: { [Op.in]: [staffBId, ownerAStaffId].filter(Boolean) } },
          { entity_type: 'hall', entity_id: String(hallBId) },
          { entity_type: 'user', entity_id: { [Op.in]: [String(ownerBId), String(managerBId)].filter(Boolean) } }
        ]
      }
    }).catch(() => {});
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
