-- Migration 004: Add email column to bookings table
ALTER TABLE bookings
  ADD COLUMN email VARCHAR(255) NULL AFTER phone;
