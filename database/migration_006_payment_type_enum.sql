-- Migration 006: Change payment_type ENUM to replace 'final'/'refund' with 'returned_money'
-- Safe to run: no existing rows used 'final' or 'refund' at time of migration.
ALTER TABLE payments
  MODIFY COLUMN payment_type ENUM('advance', 'partial', 'returned_money') NOT NULL DEFAULT 'partial';
