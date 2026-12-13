-- Migration 008
-- 1. Remove 'confirmed' from bookings.status ENUM (simplified flow: pending -> completed)
-- 2. Drop unused reference_number and notes columns from payments

USE wedding_hall_pos;

-- Convert any existing 'confirmed' bookings back to 'pending' before narrowing the ENUM
UPDATE bookings SET status = 'pending', updated_at = NOW() WHERE status = 'confirmed';

-- Narrow bookings.status ENUM
ALTER TABLE bookings
  MODIFY COLUMN status ENUM('pending', 'completed', 'cancelled') NOT NULL DEFAULT 'pending';

-- Drop unused payment columns
ALTER TABLE payments
  DROP COLUMN IF EXISTS reference_number,
  DROP COLUMN IF EXISTS notes;
