-- Wedding Hall POS System
-- Existing database patch script
-- Use this when you already have data and want to update the current DB
-- without dropping all tables.

CREATE DATABASE IF NOT EXISTS wedding_hall_pos
  CHARACTER SET utf8mb4u
  COLLATE utf8mb4_unicode_ci;

USE wedding_hall_pos;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NULL,
  role ENUM('owner', 'manager', 'admin') NOT NULL DEFAULT 'manager',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS halls (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  location VARCHAR(500) NULL,
  type ENUM('marquee', 'banquet', 'hall', 'lawn') NOT NULL,
  capacity INT NOT NULL DEFAULT 500,
  closing_time TIME NULL,
  day_pricing DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  night_pricing DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_halls_user_name (user_id, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hall_id INT NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  host_name VARCHAR(255) NULL,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(255) DEFAULT NULL,
  address TEXT NULL,
  event_date DATE NOT NULL,
  event_type ENUM('day', 'night') NULL,
  event_time TIME NULL,
  event_start_time TIME NOT NULL,
  event_end_time TIME NOT NULL,
  guest_count INT NOT NULL DEFAULT 0,
  status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  advance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  remaining_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  created_by INT NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bookings_hall_event_date (hall_id, event_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  item_name VARCHAR(255) NOT NULL,
  item_type ENUM(
    'lawn_rent',
    'guest_count',
    'entry_package',
    'stage_decoration',
    'sound_system',
    'custom'
  ) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL,
  total_price DECIMAL(12,2) NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  payment_type ENUM('advance', 'partial', 'returned_money') NOT NULL,
  payment_method ENUM('cash', 'bank_transfer', 'card', 'other') NOT NULL DEFAULT 'cash',
  payment_date DATE NOT NULL,
  created_by INT NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  document_type ENUM('agreement', 'receipt', 'invoice') NOT NULL,
  document_path VARCHAR(500) NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS uploads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NULL,
  file_name VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(50) NOT NULL,
  file_size INT NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  uploaded_by INT NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id INT NULL,
  old_value JSON NULL,
  new_value JSON NULL,
  ip_address VARCHAR(45) NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type ENUM('booking', 'payment', 'reminder', 'system') NOT NULL DEFAULT 'system',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20) NULL AFTER name,
  ADD COLUMN IF NOT EXISTS role ENUM('owner', 'manager', 'admin') NOT NULL DEFAULT 'manager' AFTER phone,
  ADD COLUMN IF NOT EXISTS is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER role,
  ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN IF NOT EXISTS created_by INT NULL AFTER token_version,
  ADD COLUMN IF NOT EXISTS owner_id INT NULL AFTER created_by,
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER owner_id,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

UPDATE users u
SET u.owner_id = (
  SELECT p.owner_id FROM properties p WHERE p.manager_id = u.id LIMIT 1
)
WHERE u.role = 'manager' AND u.owner_id IS NULL;

ALTER TABLE halls
  ADD COLUMN IF NOT EXISTS location VARCHAR(500) NULL AFTER name,
  ADD COLUMN IF NOT EXISTS capacity INT NOT NULL DEFAULT 500 AFTER type,
  ADD COLUMN IF NOT EXISTS closing_time TIME NULL AFTER capacity,
  ADD COLUMN IF NOT EXISTS day_pricing DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER closing_time,
  ADD COLUMN IF NOT EXISTS night_pricing DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER day_pricing,
  ADD COLUMN IF NOT EXISTS is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER night_pricing,
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER is_active,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS host_name VARCHAR(255) NULL AFTER customer_name,
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20) NOT NULL DEFAULT '' AFTER host_name,
  ADD COLUMN IF NOT EXISTS email VARCHAR(255) DEFAULT NULL AFTER phone,
  ADD COLUMN IF NOT EXISTS address TEXT NULL AFTER phone,
  ADD COLUMN IF NOT EXISTS event_time TIME NULL AFTER event_type,
  ADD COLUMN IF NOT EXISTS event_start_time TIME NULL AFTER event_time,
  ADD COLUMN IF NOT EXISTS event_end_time TIME NULL AFTER event_start_time,
  ADD COLUMN IF NOT EXISTS guest_count INT NOT NULL DEFAULT 0 AFTER event_end_time,
  ADD COLUMN IF NOT EXISTS status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending' AFTER guest_count,
  ADD COLUMN IF NOT EXISTS notes TEXT NULL AFTER status,
  ADD COLUMN IF NOT EXISTS total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER notes,
  ADD COLUMN IF NOT EXISTS advance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER total_amount,
  ADD COLUMN IF NOT EXISTS remaining_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER advance_amount,
  ADD COLUMN IF NOT EXISTS created_by INT NOT NULL DEFAULT 1 AFTER remaining_amount,
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER created_by,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

UPDATE bookings
SET event_start_time = COALESCE(event_start_time, event_time, CASE WHEN event_type = 'night' THEN '19:00:00' ELSE '09:00:00' END),
    event_end_time = COALESCE(event_end_time, CASE WHEN event_type = 'night' THEN '23:59:00' ELSE '18:00:00' END)
WHERE event_start_time IS NULL OR event_end_time IS NULL;

ALTER TABLE bookings
  MODIFY event_start_time TIME NOT NULL,
  MODIFY event_end_time TIME NOT NULL;

ALTER TABLE booking_items
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER total_price,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS created_by INT NOT NULL DEFAULT 1 AFTER payment_date,
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER created_by,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER document_path,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

ALTER TABLE uploads
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER uploaded_by,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER ip_address,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL AFTER is_read,
  ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER deleted_at,
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NULL AFTER created_at;

UPDATE users SET updated_at = COALESCE(updated_at, created_at, NOW());
UPDATE halls SET updated_at = COALESCE(updated_at, created_at, NOW());
UPDATE bookings SET updated_at = COALESCE(updated_at, created_at, NOW());
UPDATE booking_items SET updated_at = COALESCE(updated_at, created_at, NOW());
UPDATE payments SET updated_at = COALESCE(updated_at, created_at, NOW());
UPDATE documents SET updated_at = COALESCE(updated_at, created_at, NOW());
UPDATE uploads SET updated_at = COALESCE(updated_at, created_at, NOW());
UPDATE audit_logs SET updated_at = COALESCE(updated_at, created_at, NOW());
UPDATE notifications SET updated_at = COALESCE(updated_at, created_at, NOW());

ALTER TABLE users
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE halls
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE bookings
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE booking_items
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE payments
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE documents
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE uploads
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE audit_logs
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE notifications
  MODIFY updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

DROP PROCEDURE IF EXISTS ensure_index;
DELIMITER $$
CREATE PROCEDURE ensure_index(
  IN p_table_name VARCHAR(64),
  IN p_index_name VARCHAR(64),
  IN p_index_sql TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.statistics
    WHERE table_schema = DATABASE()
      AND table_name = p_table_name
      AND index_name = p_index_name
  ) THEN
    SET @index_sql = p_index_sql;
    PREPARE stmt FROM @index_sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END $$
DELIMITER ;

CALL ensure_index('users', 'idx_users_role', 'CREATE INDEX idx_users_role ON users(role)');
CALL ensure_index('users', 'idx_users_is_active', 'CREATE INDEX idx_users_is_active ON users(is_active)');
CALL ensure_index('users', 'idx_users_created_by', 'CREATE INDEX idx_users_created_by ON users(created_by)');
CALL ensure_index('users', 'idx_users_owner_id', 'CREATE INDEX idx_users_owner_id ON users(owner_id)');
CALL ensure_index('users', 'idx_users_deleted_at', 'CREATE INDEX idx_users_deleted_at ON users(deleted_at)');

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

CALL ensure_index('halls', 'idx_halls_type', 'CREATE INDEX idx_halls_type ON halls(type)');
CALL ensure_index('halls', 'idx_halls_is_active', 'CREATE INDEX idx_halls_is_active ON halls(is_active)');
CALL ensure_index('halls', 'idx_halls_deleted_at', 'CREATE INDEX idx_halls_deleted_at ON halls(deleted_at)');

CALL ensure_index('bookings', 'idx_bookings_status', 'CREATE INDEX idx_bookings_status ON bookings(status)');
CALL ensure_index('bookings', 'idx_bookings_event_date', 'CREATE INDEX idx_bookings_event_date ON bookings(event_date)');
CALL ensure_index('bookings', 'idx_bookings_created_by', 'CREATE INDEX idx_bookings_created_by ON bookings(created_by)');
CALL ensure_index('bookings', 'idx_bookings_deleted_at', 'CREATE INDEX idx_bookings_deleted_at ON bookings(deleted_at)');

CALL ensure_index('booking_items', 'idx_booking_items_booking_id', 'CREATE INDEX idx_booking_items_booking_id ON booking_items(booking_id)');
CALL ensure_index('booking_items', 'idx_booking_items_item_type', 'CREATE INDEX idx_booking_items_item_type ON booking_items(item_type)');
CALL ensure_index('booking_items', 'idx_booking_items_deleted_at', 'CREATE INDEX idx_booking_items_deleted_at ON booking_items(deleted_at)');

CALL ensure_index('payments', 'idx_payments_booking_id', 'CREATE INDEX idx_payments_booking_id ON payments(booking_id)');
CALL ensure_index('payments', 'idx_payments_type', 'CREATE INDEX idx_payments_type ON payments(payment_type)');
CALL ensure_index('payments', 'idx_payments_date', 'CREATE INDEX idx_payments_date ON payments(payment_date)');
CALL ensure_index('payments', 'idx_payments_deleted_at', 'CREATE INDEX idx_payments_deleted_at ON payments(deleted_at)');

CALL ensure_index('documents', 'idx_documents_booking_id', 'CREATE INDEX idx_documents_booking_id ON documents(booking_id)');
CALL ensure_index('documents', 'idx_documents_type', 'CREATE INDEX idx_documents_type ON documents(document_type)');
CALL ensure_index('documents', 'idx_documents_deleted_at', 'CREATE INDEX idx_documents_deleted_at ON documents(deleted_at)');

CALL ensure_index('uploads', 'idx_uploads_booking_id', 'CREATE INDEX idx_uploads_booking_id ON uploads(booking_id)');
CALL ensure_index('uploads', 'idx_uploads_uploaded_by', 'CREATE INDEX idx_uploads_uploaded_by ON uploads(uploaded_by)');
CALL ensure_index('uploads', 'idx_uploads_deleted_at', 'CREATE INDEX idx_uploads_deleted_at ON uploads(deleted_at)');

CALL ensure_index('audit_logs', 'idx_audit_logs_user_id', 'CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id)');
CALL ensure_index('audit_logs', 'idx_audit_logs_action', 'CREATE INDEX idx_audit_logs_action ON audit_logs(action)');
CALL ensure_index('audit_logs', 'idx_audit_logs_entity', 'CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id)');
CALL ensure_index('audit_logs', 'idx_audit_logs_deleted_at', 'CREATE INDEX idx_audit_logs_deleted_at ON audit_logs(deleted_at)');

CALL ensure_index('notifications', 'idx_notifications_user_id', 'CREATE INDEX idx_notifications_user_id ON notifications(user_id)');
CALL ensure_index('notifications', 'idx_notifications_type', 'CREATE INDEX idx_notifications_type ON notifications(type)');
CALL ensure_index('notifications', 'idx_notifications_is_read', 'CREATE INDEX idx_notifications_is_read ON notifications(is_read)');
CALL ensure_index('notifications', 'idx_notifications_user_read', 'CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read)');
CALL ensure_index('notifications', 'idx_notifications_deleted_at', 'CREATE INDEX idx_notifications_deleted_at ON notifications(deleted_at)');

DROP PROCEDURE IF EXISTS ensure_index;

INSERT INTO users (id, email, password, name, phone, role, is_active, created_at, updated_at)
VALUES
  (1, 'admin@weddinghall.com', '$2a$10$B9/eJp.ce1qHIPHkn/lqpuTfFGmkC1g6pwINzqYvRU7C4ia6RMug6', 'Super Admin', '+92-300-1234567', 'admin', 1, NOW(), NOW()),
  (2, 'owner@weddinghall.com', '$2a$10$dSIV1JonZnsR4CXDFShJoeu110G69tNw.6WyuBW/YD0M55sToIBNu', 'Hall Owner', '+92-321-9876543', 'owner', 1, NOW(), NOW()),
  (3, 'manager@weddinghall.com', '$2a$10$Zw5hwdGGs0gvtFwmKqoX4OvDvSH4jXTxX6xyW7BULBwkt3zD4o1t.', 'Manager', '+92-345-1112233', 'manager', 1, NOW(), NOW())
ON DUPLICATE KEY UPDATE
  password = VALUES(password),
  name = VALUES(name),
  phone = VALUES(phone),
  role = VALUES(role),
  is_active = VALUES(is_active),
  updated_at = NOW();

INSERT INTO halls (id, user_id, name, location, type, capacity, closing_time, day_pricing, night_pricing, is_active, created_at, updated_at)
VALUES
  (1, 2, 'Grand Ballroom', '123 Main Boulevard, Lahore', 'banquet', 800, '23:00:00', 150000.00, 200000.00, 1, NOW(), NOW()),
  (2, 2, 'Royal Marquee', '456 Garden Road, Lahore', 'marquee', 1000, '00:00:00', 200000.00, 250000.00, 1, NOW(), NOW()),
  (3, 2, 'Crystal Hall', '789 Wedding Street, Lahore', 'hall', 500, '22:30:00', 100000.00, 150000.00, 1, NOW(), NOW()),
  (4, 2, 'Paradise Lawn', '321 Event Avenue, Lahore', 'lawn', 1500, '23:30:00', 250000.00, 300000.00, 1, NOW(), NOW())
ON DUPLICATE KEY UPDATE
  user_id = VALUES(user_id),
  location = VALUES(location),
  type = VALUES(type),
  capacity = VALUES(capacity),
  closing_time = VALUES(closing_time),
  day_pricing = VALUES(day_pricing),
  night_pricing = VALUES(night_pricing),
  is_active = VALUES(is_active),
  updated_at = NOW();

UPDATE bookings b
LEFT JOIN (
  SELECT booking_id, COALESCE(SUM(total_price), 0) AS items_total
  FROM booking_items
  WHERE deleted_at IS NULL
  GROUP BY booking_id
) bi ON bi.booking_id = b.id
LEFT JOIN (
  SELECT booking_id,
         COALESCE(SUM(CASE WHEN payment_type = 'returned_money' THEN -amount ELSE amount END), 0) AS paid_total
  FROM payments
  WHERE deleted_at IS NULL
  GROUP BY booking_id
) p ON p.booking_id = b.id
SET
  b.total_amount = COALESCE(bi.items_total, 0),
  b.advance_amount = COALESCE(p.paid_total, 0),
  b.remaining_amount = GREATEST(COALESCE(bi.items_total, 0) - COALESCE(p.paid_total, 0), 0),
  b.updated_at = NOW()
WHERE b.deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  `key` VARCHAR(255) NOT NULL UNIQUE,
  value TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_settings_key (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO settings (`key`, value) VALUES ('buffer_time_minutes', '0')
ON DUPLICATE KEY UPDATE value = VALUES(value);

ALTER TABLE staff
  ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL DEFAULT NULL AFTER status,
  ADD INDEX IF NOT EXISTS idx_staff_deleted_at (deleted_at);

-- Super admin API notes
-- /api/auth/users
-- /api/auth/register
-- /api/auth/users/:id
-- /api/auth/users/:id/toggle-status
-- /api/auth/users/:id
-- /api/dashboard/*
-- /api/notifications/*
