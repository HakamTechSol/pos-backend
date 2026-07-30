const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config();

async function createAdmin() {
  try {
    // Connect to MySQL
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'wedding_hall_pos'
    });

    console.log('Connected to MySQL');

    // Delete existing admin
    await connection.execute("DELETE FROM users WHERE email = 'admin@weddinghall.com'");
    console.log('Deleted existing admin user');

    // Generate password hash
    const password = 'admin123';
    const hash = await bcrypt.hash(password, 10);
    console.log('Generated hash:', hash);

    // Insert new admin with pre-hashed password
    await connection.execute(
      "INSERT INTO users (email, password, name, phone, role) VALUES (?, ?, ?, ?, ?)",
      ['admin@weddinghall.com', hash, 'Super Admin', '+92-300-1234567', 'super_admin']
    );

    console.log('Admin user created successfully!');

    // Verify
    const [rows] = await connection.execute(
      "SELECT id, email, name, role FROM users WHERE email = ?",
      ['admin@weddinghall.com']
    );
    console.log('User in database:', rows);

    // Test password locally
    const testResult = await bcrypt.compare('admin123', hash);
    console.log('Local password test:', testResult);

    await connection.end();
    console.log('\n✅ Login credentials:');
    console.log('   Email: admin@weddinghall.com');
    console.log('   Password: admin123');

    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

createAdmin();
