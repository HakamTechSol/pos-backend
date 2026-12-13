-- Migration 009
-- Change properties.owner_id and staff.owner_id FK delete rules from CASCADE to RESTRICT.
-- A user delete can never hard-delete their properties/staff; this matches the
-- bookings.created_by / bookings.property_id / payments.created_by RESTRICT rules.

USE wedding_hall_pos;

ALTER TABLE properties DROP FOREIGN KEY fk_properties_owner;
ALTER TABLE properties
  ADD CONSTRAINT fk_properties_owner
    FOREIGN KEY (owner_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE staff DROP FOREIGN KEY fk_staff_owner;
ALTER TABLE staff
  ADD CONSTRAINT fk_staff_owner
    FOREIGN KEY (owner_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;
