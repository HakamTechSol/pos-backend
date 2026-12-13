const { sequelize } = require('../config/database');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function setupAdmin() {
  try {
    await sequelize.authenticate();
    console.log('Database connected');

    // Generate correct bcrypt hash
    const password = 'admin123';
    const hash = await bcrypt.hash(password, 10);
    console.log('Generated password hash:', hash);

    // Delete existing admin (hard delete so email can be reused)
    await User.scope('all').destroy({ where: { email: 'admin@weddinghall.com' }, force: true });
    console.log('Deleted existing admin');

    // Create new admin
    const admin = await User.create({
      email: 'admin@weddinghall.com',
      password: password, // Will be hashed by model's beforeCreate hook
      name: 'Super Admin',
      phone: '+92-300-1234567',
      role: 'admin',
      is_active: true
    });

    console.log('Admin created:', admin.email);

    // Verify
    const verify = await User.scope('all').findOne({ where: { email: 'admin@weddinghall.com' } });
    console.log('Password in DB:', verify.password);

    // Test password comparison
    const test = await bcrypt.compare('admin123', verify.password);
    console.log('Password test result:', test);

    await sequelize.close();
    console.log('\n✅ Admin setup complete!');
    console.log('Login with: admin@weddinghall.com / admin123');

    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

setupAdmin();
