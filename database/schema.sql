-- Wedding Hall POS System
-- Clean database schema aligned with the current Sequelize models

CREATE DATABASE IF NOT EXISTS wedding_hall_pos
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE wedding_hall_pos;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS uploads;
DROP TABLE IF EXISTS documents;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS booking_items;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS staff;
DROP TABLE IF EXISTS properties;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NULL,
  role ENUM('owner', 'manager', 'admin') NOT NULL DEFAULT 'manager',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  token_version INT NOT NULL DEFAULT 0,
  created_by INT NULL,
  owner_id INT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_is_active (is_active),
  INDEX users_created_by (created_by),
  INDEX users_owner_id (owner_id),
  CONSTRAINT fk_users_created_by
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_users_owner
    FOREIGN KEY (owner_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE properties (
  id INT AUTO_INCREMENT PRIMARY KEY,
  owner_id INT NOT NULL,
  manager_id INT NULL,
  name VARCHAR(255) NOT NULL,
  property_type ENUM('hall', 'banquet', 'marquee') NOT NULL,
  address VARCHAR(500) NULL,
  capacity INT NOT NULL DEFAULT 500,
  rent_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  description TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_properties_owner
    FOREIGN KEY (owner_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_properties_manager
    FOREIGN KEY (manager_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT uq_properties_owner_name UNIQUE (owner_id, name),
  INDEX idx_properties_owner_id (owner_id),
  INDEX idx_properties_manager_id (manager_id),
  INDEX idx_properties_is_active (is_active),
  INDEX idx_properties_type (property_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE staff (
  id CHAR(36) PRIMARY KEY,
  owner_id INT NOT NULL,
  property_id INT NULL,
  name VARCHAR(255) NOT NULL,
  age INT NOT NULL,
  cnic VARCHAR(30) NOT NULL UNIQUE,
  photo VARCHAR(500) NULL,
  joining_date DATE NOT NULL,
  email VARCHAR(255) NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  password VARCHAR(255) NOT NULL,
  salary DECIMAL(12,2) NOT NULL,
  staff_type ENUM('waiter', 'caterer', 'cleaner', 'security') NOT NULL,
  address TEXT NULL,
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_staff_owner
    FOREIGN KEY (owner_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_staff_property
    FOREIGN KEY (property_id) REFERENCES properties(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_staff_owner_id (owner_id),
  INDEX idx_staff_property_id (property_id),
  INDEX idx_staff_type (staff_type),
  INDEX idx_staff_deleted_at (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  property_id INT NOT NULL,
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
  status ENUM('pending', 'confirmed', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  advance_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  remaining_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  created_by INT NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bookings_property
    FOREIGN KEY (property_id) REFERENCES properties(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_bookings_creator
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT uq_bookings_property_event_date UNIQUE (property_id, event_date),
  INDEX idx_bookings_property_id (property_id),
  INDEX idx_bookings_event_date (event_date),
  INDEX idx_bookings_status (status),
  INDEX idx_bookings_created_by (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  item_name VARCHAR(255) NOT NULL,
  item_type ENUM('venue_rent', 'guest_count', 'entry_package', 'stage_decoration', 'sound_system', 'catering', 'custom') NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL,
  total_price DECIMAL(12,2) NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_booking_items_booking
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  INDEX idx_booking_items_booking_id (booking_id),
  INDEX idx_booking_items_item_type (item_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  payment_type ENUM('advance', 'partial', 'returned_money') NOT NULL,
  payment_method ENUM('cash', 'bank_transfer', 'card', 'other') NOT NULL DEFAULT 'cash',
  payment_date DATE NOT NULL,
  created_by INT NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_payments_booking
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_payments_creator
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_payments_booking_id (booking_id),
  INDEX idx_payments_payment_date (payment_date),
  INDEX idx_payments_created_by (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  document_type ENUM('agreement', 'receipt', 'invoice') NOT NULL,
  document_path VARCHAR(500) NOT NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_documents_booking
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  INDEX idx_documents_booking_id (booking_id),
  INDEX idx_documents_type (document_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE uploads (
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
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_uploads_booking
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_uploads_uploader
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_uploads_booking_id (booking_id),
  INDEX idx_uploads_uploaded_by (uploaded_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(64) NULL,
  old_value JSON NULL,
  new_value JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_logs_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  INDEX idx_audit_logs_user_id (user_id),
  INDEX idx_audit_logs_entity (entity_type, entity_id),
  INDEX idx_audit_logs_action (action),
  INDEX idx_audit_logs_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type ENUM('booking', 'payment', 'reminder', 'system') NOT NULL DEFAULT 'system',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  INDEX idx_notifications_user_id (user_id),
  INDEX idx_notifications_is_read (is_read),
  INDEX idx_notifications_user_read (user_id, is_read),
  INDEX idx_notifications_type (type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  `key` VARCHAR(255) NOT NULL UNIQUE,
  value TEXT NULL,
  deleted_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO settings (`key`, value) VALUES ('buffer_time_minutes', '0');

-- Demo accounts
-- owner@weddinghall.com   -> owner123
-- manager1@weddinghall.com -> manager123
-- manager2@weddinghall.com -> manager123
INSERT INTO users (id, email, password, name, phone, role, is_active, token_version) VALUES
  (1, 'owner@weddinghall.com', '$2a$10$hcGW0joefnKkCgq8VpygLOtAmJRQijA1iYPy1yHbRSsKgh9QzedL2', 'Hall Owner', '+92-321-9876543', 'owner', 1, 0),
  (2, 'manager1@weddinghall.com', '$2a$10$59V5rsuGbSmCb.ygpxqqCO9OcRyyurrxiuNIrwPvTb97hhp8kLmI.', 'Operations Manager', '+92-345-1112233', 'manager', 1, 0),
  (3, 'manager2@weddinghall.com', '$2a$10$59V5rsuGbSmCb.ygpxqqCO9OcRyyurrxiuNIrwPvTb97hhp8kLmI.', 'Sales Manager', '+92-300-2223344', 'manager', 1, 0);

INSERT INTO properties (id, owner_id, manager_id, name, property_type, address, capacity, rent_amount, description) VALUES
  (1, 1, 2, 'Grand Ballroom', 'banquet', '123 Main Boulevard, Lahore', 800, 200000.00, 'Premium banquet for weddings and corporate events'),
  (2, 1, 2, 'Royal Marquee', 'marquee', '456 Garden Road, Lahore', 1000, 250000.00, 'Spacious marquee setup with lawn service'),
  (3, 1, 3, 'Crystal Hall', 'hall', '789 Wedding Street, Lahore', 500, 150000.00, 'Compact hall for intimate events');

INSERT INTO staff (id, owner_id, property_id, name, age, cnic, photo, joining_date, email, phone, password, salary, staff_type, address, status) VALUES
  ('5b5f3c21-3f73-4dd7-a3a7-7b63db8d4201', 1, 1, 'Ali Raza', 28, '35202-1234567-1', NULL, '2026-01-10', 'ali.raza@weddinghall.com', '+92-300-1000001', '$2a$10$hcGW0joefnKkCgq8VpygLOtAmJRQijA1iYPy1yHbRSsKgh9QzedL2', 45000.00, 'waiter', 'Lahore', 'active'),
  ('e17cf3a5-0e29-4fdf-97dd-00c3e6a3e6d2', 1, 2, 'Usman Tariq', 31, '35202-7654321-9', NULL, '2026-02-05', 'usman.tariq@weddinghall.com', '+92-300-1000002', '$2a$10$hcGW0joefnKkCgq8VpygLOtAmJRQijA1iYPy1yHbRSsKgh9QzedL2', 52000.00, 'security', 'Lahore', 'active');

INSERT INTO bookings (id, property_id, customer_name, host_name, phone, address, event_date, event_type, event_time, event_start_time, event_end_time, guest_count, status, notes, total_amount, advance_amount, remaining_amount, created_by) VALUES
  (1, 1, 'Ahmed Khan', 'Imran Khan', '+92-300-1112233', 'House 10, Block B, DHA, Lahore', '2026-06-15', 'night', '19:00:00', '19:00:00', '23:59:00', 500, 'pending', 'Wedding ceremony and dinner', 200000.00, 100000.00, 100000.00, 2),
  (2, 2, 'Fatima Bibi', 'Hassan Ali', '+92-321-4445566', 'Flat 5, Gulberg III, Lahore', '2026-06-18', 'night', '20:00:00', '20:00:00', '23:59:00', 800, 'pending', 'Engagement party', 250000.00, 50000.00, 200000.00, 2),
  (3, 3, 'Bilal Shah', 'Rashid Shah', '+92-345-7778899', 'Shop 12, Anarkali, Lahore', '2026-06-20', 'day', '12:00:00', '12:00:00', '18:00:00', 300, 'pending', 'Mehndi ceremony', 150000.00, 100000.00, 50000.00, 3);

INSERT INTO booking_items (booking_id, item_name, item_type, quantity, unit_price, total_price) VALUES
  (1, 'Venue Rent - Night', 'venue_rent', 1, 200000.00, 200000.00),
  (1, 'Premium Catering', 'catering', 500, 1500.00, 750000.00),
  (2, 'Venue Rent - Night', 'venue_rent', 1, 250000.00, 250000.00),
  (2, 'Stage Decoration', 'stage_decoration', 1, 75000.00, 75000.00),
  (3, 'Venue Rent - Day', 'venue_rent', 1, 150000.00, 150000.00),
  (3, 'Sound System', 'sound_system', 1, 20000.00, 20000.00);

INSERT INTO payments (booking_id, amount, payment_type, payment_method, payment_date, created_by) VALUES
  (1, 100000.00, 'advance', 'bank_transfer', '2026-05-20', 2),
  (2, 50000.00, 'advance', 'cash', '2026-05-22', 2),
  (3, 100000.00, 'advance', 'bank_transfer', '2026-05-25', 2);

INSERT INTO documents (booking_id, document_type, document_path) VALUES
  (1, 'agreement', 'uploads/documents/agreement-booking-1.pdf'),
  (1, 'receipt', 'uploads/documents/receipt-booking-1.pdf'),
  (2, 'invoice', 'uploads/documents/invoice-booking-2.pdf');

INSERT INTO uploads (booking_id, file_name, original_name, file_type, file_size, file_path, uploaded_by) VALUES
  (1, 'agreement-booking-1.pdf', 'agreement.pdf', 'application/pdf', 245760, 'uploads/documents/agreement-booking-1.pdf', 2),
  (2, 'customer-cnic.jpg', 'cnic.jpg', 'image/jpeg', 184320, 'uploads/customers/customer-cnic.jpg', 2);

INSERT INTO notifications (user_id, title, message, type, is_read) VALUES
  (1, 'New Booking', 'New booking created for Grand Ballroom on 2026-06-15', 'booking', 0),
  (2, 'Payment Received', 'Payment of Rs. 100,000 received for booking #1', 'payment', 0),
  (3, 'Booking Received', 'Booking for Bilal Shah has been received with advance', 'booking', 1);

INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_value, new_value, ip_address) VALUES
  (1, 'login', 'user', '1', NULL, JSON_OBJECT('email', 'owner@weddinghall.com', 'role', 'owner'), '127.0.0.1'),
  (2, 'create', 'booking', '1', NULL, JSON_OBJECT('customer_name', 'Ahmed Khan', 'property_id', 1), '127.0.0.1'),
  (3, 'create', 'payment', '3', NULL, JSON_OBJECT('amount', 100000, 'booking_id', 3), '127.0.0.1');

ALTER TABLE users AUTO_INCREMENT = 4;
ALTER TABLE properties AUTO_INCREMENT = 4;
ALTER TABLE bookings AUTO_INCREMENT = 4;
ALTER TABLE booking_items AUTO_INCREMENT = 7;
ALTER TABLE payments AUTO_INCREMENT = 4;
ALTER TABLE documents AUTO_INCREMENT = 4;
ALTER TABLE uploads AUTO_INCREMENT = 3;
ALTER TABLE notifications AUTO_INCREMENT = 4;
ALTER TABLE audit_logs AUTO_INCREMENT = 4;
