-- Wedding Hall POS System
-- Migration 001: Clean up roles ENUM
-- Removes legacy values (super_admin, hall_owner, staff)
-- Adds 'admin' as a full-access role
-- Run this AFTER backing up your database

USE wedding_hall_pos;

-- Step 1: Check for legacy roles
SELECT id, email, name, role FROM users WHERE role IN ('super_admin', 'hall_owner', 'staff');

-- Step 2: Migrate legacy roles to new roles
-- super_admin -> admin, hall_owner -> owner, staff -> manager
UPDATE users
SET role = CASE
  WHEN role = 'super_admin' THEN 'admin'
  WHEN role = 'hall_owner' THEN 'owner'
  WHEN role = 'staff' THEN 'manager'
  ELSE role
END
WHERE role IN ('super_admin', 'hall_owner', 'staff');

-- Step 3: Alter the ENUM to the new set
ALTER TABLE users
  MODIFY COLUMN role ENUM('owner', 'manager', 'admin') NOT NULL DEFAULT 'manager';

-- Step 4: Verify the migration
SELECT role, COUNT(*) as count FROM users GROUP BY role;
