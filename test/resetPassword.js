const { sequelize } = require('../config/database');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function resetPassword() {
  try {
    await sequelize.authenticate();
    console.log('Connected to database');

    const admin = await User.findOne({ where: { email: 'admin@weddinghall.com' } });
    
    if (admin) {
      admin.password = 'admin123';
      admin.role = 'admin';
      admin.is_active = true;
      await admin.save();
      console.log('Password reset successfully!');
      console.log('Email: admin@weddinghall.com');
      console.log('Password: admin123');
      console.log('Role: admin');
    } else {
      console.log('Admin user not found. Creating new admin...');
      await User.create({
        email: 'admin@weddinghall.com',
        password: 'admin123',
        name: 'Super Admin',
        phone: '+92-300-1234567',
        role: 'admin'
      });
      console.log('Admin user created!');
    }

    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

resetPassword();
