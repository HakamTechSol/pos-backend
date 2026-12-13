-- Seed default admin user
-- Password: admin123 (bcrypt hashed)
-- Run this AFTER the users table is created (by Sequelize sync)

INSERT INTO users (name, email, password, role, is_active, token_version, created_at, updated_at)
SELECT * FROM (
  SELECT 'Super Admin' AS name,
         'admin@weddinghall.com' AS email,
         '$2a$10$1p31oFXuvjtyT/pACH1.muTcotR9UwoPu4r5lzH4IPDYE2nRYoiEm' AS password,
         'admin' AS role,
         1 AS is_active,
         0 AS token_version,
         NOW() AS created_at,
         NOW() AS updated_at
) AS tmp
WHERE NOT EXISTS (
  SELECT 1 FROM users WHERE email = 'admin@weddinghall.com'
);
