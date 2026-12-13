const { sequelize } = require('../config/database');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function testLogin() {
  try {
    await sequelize.authenticate();
    console.log('Database connected');

    const demoUsers = [
      ['admin@weddinghall.com', 'admin123', 'Super Admin', 'admin'],
      ['owner@weddinghall.com', 'owner123', 'Hall Owner', 'owner'],
      ['manager@weddinghall.com', 'manager123', 'Manager', 'manager']
    ];

    for (const [email, password, name, role] of demoUsers) {
      let user = await User.scope('all').findOne({ where: { email } });

      if (!user) {
        console.log(`Creating missing user: ${email}`);
        user = await User.create({
          email,
          password,
          name,
          role
        });
      }

      const isMatch = await bcrypt.compare(password, user.password);
      console.log(email, 'password test result:', isMatch);

      if (!isMatch) {
        console.log(`Resetting password for ${email}...`);
        user.password = password;
        user.name = name;
        user.role = role;
        user.is_active = true;
        await user.save();
      }
    }

    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

testLogin();
