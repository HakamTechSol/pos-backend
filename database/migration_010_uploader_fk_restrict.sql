-- Migration 010
-- Change uploads.uploaded_by FK delete rule from CASCADE to RESTRICT.
-- A user delete can never hard-delete their uploads; this matches the
-- properties.owner_id / staff.owner_id RESTRICT rules.
-- Note: uploads.uploaded_by is NOT NULL, so SET NULL is not an option.

USE wedding_hall_pos;

ALTER TABLE uploads DROP FOREIGN KEY fk_uploads_uploader;
ALTER TABLE uploads
  ADD CONSTRAINT fk_uploads_uploader
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;
