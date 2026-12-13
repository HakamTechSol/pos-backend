-- Wedding Hall POS System
-- Migration 003: Add soft delete support to staff table
-- Run this AFTER migration_002_settings_table.sql

USE wedding_hall_pos;

ALTER TABLE staff
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL DEFAULT NULL AFTER status,
  ADD INDEX idx_staff_deleted_at (deleted_at);
