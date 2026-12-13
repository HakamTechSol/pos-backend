-- Migration 011
-- 1. Drop duplicate indexes auto-created by sequelize.sync() on every boot.
--    The canonical idx_* / uq_* / email / cnic / key indexes from schema.sql are kept.
-- 2. Drop unused payments.reference_number and payments.notes (migration 008, never applied).
-- 3. Seed settings.buffer_time_minutes (used by booking buffer-time validation).
-- 4. Clear legacy documents table (superseded by uploads).
--
-- Uses DROP INDEX IF EXISTS (MariaDB) so re-applying is safe.

USE wedding_hall_pos;

-- users
DROP INDEX IF EXISTS users_email ON users;
DROP INDEX IF EXISTS users_is_active ON users;
DROP INDEX IF EXISTS users_role ON users;
-- users.created_by / users.owner_id are the only indexes serving their FKs
-- and have no duplicate; they are kept as-is (schema.sql matches these names).

-- properties
DROP INDEX IF EXISTS properties_is_active ON properties;
DROP INDEX IF EXISTS properties_manager_id ON properties;
DROP INDEX IF EXISTS properties_owner_id ON properties;
DROP INDEX IF EXISTS properties_owner_id_name ON properties;
DROP INDEX IF EXISTS properties_property_type ON properties;

-- staff
DROP INDEX IF EXISTS staff_cnic ON staff;
DROP INDEX IF EXISTS staff_owner_id ON staff;
DROP INDEX IF EXISTS staff_property_id ON staff;
DROP INDEX IF EXISTS staff_staff_type ON staff;

-- bookings
DROP INDEX IF EXISTS bookings_created_by ON bookings;
DROP INDEX IF EXISTS bookings_event_date ON bookings;
DROP INDEX IF EXISTS bookings_property_id ON bookings;
DROP INDEX IF EXISTS bookings_property_id_event_date ON bookings;
DROP INDEX IF EXISTS bookings_status ON bookings;

-- booking_items
DROP INDEX IF EXISTS booking_items_booking_id ON booking_items;
DROP INDEX IF EXISTS booking_items_item_type ON booking_items;

-- payments
DROP INDEX IF EXISTS payments_booking_id ON payments;
DROP INDEX IF EXISTS payments_created_by ON payments;
DROP INDEX IF EXISTS payments_payment_date ON payments;

-- documents
DROP INDEX IF EXISTS documents_booking_id ON documents;
DROP INDEX IF EXISTS documents_document_type ON documents;

-- uploads
DROP INDEX IF EXISTS uploads_booking_id ON uploads;
DROP INDEX IF EXISTS uploads_uploaded_by ON uploads;

-- audit_logs
DROP INDEX IF EXISTS audit_logs_action ON audit_logs;
DROP INDEX IF EXISTS audit_logs_created_at ON audit_logs;
DROP INDEX IF EXISTS audit_logs_entity_type_entity_id ON audit_logs;
DROP INDEX IF EXISTS audit_logs_user_id ON audit_logs;

-- notifications
DROP INDEX IF EXISTS notifications_is_read ON notifications;
DROP INDEX IF EXISTS notifications_type ON notifications;
DROP INDEX IF EXISTS notifications_user_id ON notifications;
DROP INDEX IF EXISTS notifications_user_id_is_read ON notifications;

-- settings
DROP INDEX IF EXISTS settings_key ON settings;

-- Drop unused payment columns (migration 008, never applied)
ALTER TABLE payments
  DROP COLUMN IF EXISTS reference_number,
  DROP COLUMN IF EXISTS notes;

-- Seed buffer_time_minutes setting
INSERT INTO settings (`key`, value) VALUES ('buffer_time_minutes', '0')
  ON DUPLICATE KEY UPDATE value = '0';

-- Clear legacy documents (superseded by uploads)
DELETE FROM documents;
