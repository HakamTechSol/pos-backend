-- Migration 002: Multi-owner (multi-tenant) user model
-- Adds created_by + owner_id to users, removes single-owner guard/index.
-- Role enum already ENUM('owner','manager','admin') DEFAULT 'manager' on live DB.

USE wedding_hall_pos;

-- 1. Add columns
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS created_by INT NULL AFTER token_version,
  ADD COLUMN IF NOT EXISTS owner_id INT NULL AFTER created_by;

-- 2. Backfill owner_id for existing managers from their managed properties
UPDATE users u
SET u.owner_id = (
  SELECT p.owner_id FROM properties p WHERE p.manager_id = u.id LIMIT 1
)
WHERE u.role = 'manager' AND u.owner_id IS NULL;

-- 3. Foreign keys (MariaDB has no ADD CONSTRAINT IF NOT EXISTS -> helper proc)
DROP PROCEDURE IF EXISTS ensure_fk;
DELIMITER $$
CREATE PROCEDURE ensure_fk(
  IN p_table VARCHAR(64),
  IN p_fk_name VARCHAR(64),
  IN p_fk_sql TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = DATABASE()
      AND table_name = p_table
      AND constraint_name = p_fk_name
  ) THEN
    SET @fk_sql = p_fk_sql;
    PREPARE stmt FROM @fk_sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END $$
DELIMITER ;

CALL ensure_fk('users', 'fk_users_created_by', 'ALTER TABLE users ADD CONSTRAINT fk_users_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL');
CALL ensure_fk('users', 'fk_users_owner', 'ALTER TABLE users ADD CONSTRAINT fk_users_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL');

-- 4. Drop single-owner unique index if it ever exists (verified absent on live DB)
ALTER TABLE users DROP INDEX IF EXISTS uq_users_single_super_admin;
