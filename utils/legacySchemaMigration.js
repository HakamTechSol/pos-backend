const { QueryTypes } = require('sequelize');
const logger = require('../config/logger');

async function tableExists(sequelize, tableName) {
  const [result] = await sequelize.query(
    'SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?',
    { replacements: [tableName], type: QueryTypes.SELECT }
  );

  return Number(result.count) > 0;
}

async function columnExists(sequelize, tableName, columnName) {
  const [result] = await sequelize.query(
    'SELECT COUNT(*) AS count FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
    { replacements: [tableName, columnName], type: QueryTypes.SELECT }
  );

  return Number(result.count) > 0;
}

async function ensureColumn(sequelize, tableName, columnName, definition) {
  if (await columnExists(sequelize, tableName, columnName)) {
    return false;
  }

  await sequelize.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`);
  return true;
}

async function renameColumnIfExists(sequelize, tableName, oldName, newName, definition = null) {
  if (await columnExists(sequelize, tableName, newName)) {
    return true;
  }

  if (await columnExists(sequelize, tableName, oldName)) {
    await sequelize.query(`ALTER TABLE \`${tableName}\` CHANGE COLUMN \`${oldName}\` \`${newName}\` ${definition}`);
    return true;
  }

  return false;
}

async function ensureLegacyUsersMatchCurrentRoles(sequelize) {
  if (!(await tableExists(sequelize, 'users')) || !(await columnExists(sequelize, 'users', 'role'))) {
    return;
  }

  await sequelize.query(
    "ALTER TABLE users MODIFY COLUMN role ENUM('super_admin', 'hall_owner', 'staff', 'owner', 'manager') NOT NULL DEFAULT 'manager'"
  );

  const users = await sequelize.query(
    'SELECT id, role FROM users WHERE deleted_at IS NULL OR deleted_at IS NOT NULL ORDER BY id ASC',
    { type: QueryTypes.SELECT }
  );

  if (!users.length) {
    return;
  }

  const hasCurrentRoles = users.every((user) => ['owner', 'manager'].includes(user.role));
  if (hasCurrentRoles) {
    return;
  }

  const hallOwner = users.find((user) => user.role === 'hall_owner');
  const existingOwner = users.find((user) => user.role === 'owner');
  const superAdmin = users.find((user) => user.role === 'super_admin');
  const chosenOwner = existingOwner || hallOwner || superAdmin || users[0];

  await sequelize.query(
    'UPDATE users SET role = CASE WHEN id = ? THEN \'owner\' ELSE \'manager\' END',
    { replacements: [chosenOwner.id] }
  );

  logger.info(`Normalized legacy user roles. Owner user id: ${chosenOwner.id}`);
}

async function backfillHallOwnership(sequelize) {
  if (!(await tableExists(sequelize, 'halls'))) {
    return;
  }

  const hasLegacyUserId = await columnExists(sequelize, 'halls', 'user_id');
  await ensureColumn(sequelize, 'halls', 'owner_id', 'INT NULL');
  await ensureColumn(sequelize, 'halls', 'manager_id', 'INT NULL');
  await ensureColumn(sequelize, 'halls', 'rent', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');

  if (hasLegacyUserId) {
    await sequelize.query('UPDATE halls SET owner_id = COALESCE(owner_id, user_id) WHERE owner_id IS NULL');
  }

  if (await columnExists(sequelize, 'halls', 'night_pricing')) {
    await sequelize.query('UPDATE halls SET rent = COALESCE(NULLIF(rent, 0), night_pricing, 0)');
  } else if (await columnExists(sequelize, 'halls', 'day_pricing')) {
    await sequelize.query('UPDATE halls SET rent = COALESCE(NULLIF(rent, 0), day_pricing, 0)');
  }

  await sequelize.query("UPDATE halls SET type = 'marquee' WHERE type = 'lawn'");

  const [ownerlessHall] = await sequelize.query(
    'SELECT id FROM halls WHERE owner_id IS NULL LIMIT 1',
    { type: QueryTypes.SELECT }
  );

  if (ownerlessHall) {
    const [owner] = await sequelize.query(
      "SELECT id FROM users WHERE role = 'owner' ORDER BY id ASC LIMIT 1",
      { type: QueryTypes.SELECT }
    );

    if (owner) {
      await sequelize.query('UPDATE halls SET owner_id = ? WHERE owner_id IS NULL', {
        replacements: [owner.id]
      });
    }
  }

  await sequelize.query('ALTER TABLE halls MODIFY COLUMN owner_id INT NOT NULL');
}

async function migrateHallsToProperties(sequelize) {
  const hasProperties = await tableExists(sequelize, 'properties');
  const hasHalls = await tableExists(sequelize, 'halls');

  if (!hasHalls || hasProperties) {
    return;
  }

  await sequelize.query('RENAME TABLE halls TO properties');

  await renameColumnIfExists(sequelize, 'properties', 'location', 'address', 'VARCHAR(500) NULL');
  await renameColumnIfExists(sequelize, 'properties', 'type', 'property_type', "ENUM('hall', 'banquet', 'marquee') NOT NULL");
  await renameColumnIfExists(sequelize, 'properties', 'rent', 'rent_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');

  await ensureColumn(sequelize, 'properties', 'description', 'TEXT NULL');
  await ensureColumn(sequelize, 'properties', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');
  await ensureColumn(sequelize, 'properties', 'deleted_at', 'DATETIME NULL');

  if (await columnExists(sequelize, 'bookings', 'hall_id')) {
    await renameColumnIfExists(sequelize, 'bookings', 'hall_id', 'property_id', 'INT NOT NULL');
    await sequelize.query('ALTER TABLE bookings DROP INDEX uq_bookings_hall_event_date').catch(() => {});
    await sequelize.query('ALTER TABLE bookings ADD UNIQUE KEY uq_bookings_property_event_date (property_id, event_date)').catch(() => {});
  }

  if (await columnExists(sequelize, 'staff', 'assigned_hall_id')) {
    await renameColumnIfExists(sequelize, 'staff', 'assigned_hall_id', 'property_id', 'INT NULL');
  }

  if (await columnExists(sequelize, 'staff', 'created_by')) {
    await renameColumnIfExists(sequelize, 'staff', 'created_by', 'owner_id', 'INT NOT NULL');
  }

  await ensureColumn(sequelize, 'staff', 'password', 'VARCHAR(255) NOT NULL DEFAULT \"\"');
  await ensureColumn(sequelize, 'staff', 'address', 'TEXT NULL');
  await ensureColumn(sequelize, 'staff', 'status', "ENUM('active', 'inactive') NOT NULL DEFAULT 'active'");
}

async function migrateLegacySchema(sequelize) {
  try {
    await ensureLegacyUsersMatchCurrentRoles(sequelize);
    await migrateHallsToProperties(sequelize);
    await backfillHallOwnership(sequelize);
  } catch (error) {
    logger.error('Legacy schema migration failed:', error);
    throw error;
  }
}

module.exports = { migrateLegacySchema };
