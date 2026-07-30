const { sequelize } = require('../config/database');
const { User } = require('../models');

const syncDatabase = async () => {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('Connected successfully!');

    console.log('Syncing database...');
    await sequelize.sync({ force: false, alter: true });
    console.log('Database synced!');

    const adminExists = await User.findOne({ where: { email: 'admin@weddinghall.com' } });
    
    if (!adminExists) {
      console.log('Creating default admin user...');
      await User.create({
        email: 'admin@weddinghall.com',
        password: 'admin123',
        name: 'Super Admin',
        phone: '+92-300-1234567',
        role: 'super_admin'
      });
      console.log('Default admin user created!');
      console.log('Email: admin@weddinghall.com');
      console.log('Password: admin123');
    }

    console.log('\nDatabase setup complete!');
    process.exit(0);
  } catch (error) {
    console.error('Database sync failed:', error);
    process.exit(1);
  }
};

syncDatabase();
