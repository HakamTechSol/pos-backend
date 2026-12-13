-- Wedding Hall POS System
-- Migration 002: Create settings table
-- Stores key-value configuration pairs (e.g., buffer_time_minutes)
-- Run this AFTER migration_001_cleanup_roles.sql

USE wedding_hall_pos;

CREATE TABLE IF NOT EXISTS settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  `key` VARCHAR(255) NOT NULL UNIQUE,
  value TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_settings_key (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO settings (`key`, value) VALUES ('buffer_time_minutes', '0')
ON DUPLICATE KEY UPDATE value = VALUES(value);
