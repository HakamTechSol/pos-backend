require('dotenv').config();
const { sequelize } = require('../config/database');
const { User, Booking, BookingItem, Payment } = require('../models');

const DEMO_USERS = [
  {
    email: 'admin@weddinghall.com',
    password: 'admin123',
    name: 'Super Admin',
    phone: '+92-300-1234567',
    role: 'super_admin'
  },
  {
    email: 'owner@weddinghall.com',
    password: 'owner123',
    name: 'Hall Owner',
    phone: '+92-321-9876543',
    role: 'hall_owner'
  },
  {
    email: 'staff@weddinghall.com',
    password: 'staff123',
    name: 'Staff Member',
    phone: '+92-345-1112233',
    role: 'staff'
  }
];

async function ensureDemoUsers() {
  for (const demoUser of DEMO_USERS) {
    const existingUser = await User.findOne({ where: { email: demoUser.email } });

    if (!existingUser) {
      await User.create(demoUser);
      continue;
    }

    existingUser.name = demoUser.name;
    existingUser.phone = demoUser.phone;
    existingUser.role = demoUser.role;
    existingUser.is_active = true;
    existingUser.password = demoUser.password;
    await existingUser.save();
  }
}

async function ensureTimestampColumn(tableName, columnName) {
  const queryInterface = sequelize.getQueryInterface();
  const table = await queryInterface.describeTable(tableName);

  if (table[columnName]) {
    return;
  }

  await queryInterface.addColumn(tableName, columnName, {
    type: 'DATETIME',
    allowNull: true
  });

  const sourceColumn = table.created_at ? 'created_at' : null;
  if (sourceColumn) {
    await sequelize.query(
      `UPDATE \`${tableName}\` SET \`${columnName}\` = COALESCE(\`${columnName}\`, \`${sourceColumn}\`, NOW())`
    );
  } else {
    await sequelize.query(
      `UPDATE \`${tableName}\` SET \`${columnName}\` = COALESCE(\`${columnName}\`, NOW())`
    );
  }
}

async function prepareLegacyTables() {
  const timestampTables = [
    'booking_items',
    'payments',
    'documents',
    'uploads',
    'audit_logs',
    'notifications'
  ];

  for (const tableName of timestampTables) {
    await ensureTimestampColumn(tableName, 'updated_at');
  }
}

async function syncBookingTotals() {
  const bookings = await Booking.findAll({
    include: [
      {
        model: BookingItem,
        as: 'items',
        attributes: ['id', 'total_price']
      },
      {
        model: Payment,
        as: 'payments',
        attributes: ['id', 'amount', 'payment_type']
      }
    ]
  });

  for (const booking of bookings) {
    const itemsTotal = (booking.items || []).reduce(
      (sum, item) => sum + parseFloat(item.total_price || 0),
      0
    );

    const netPaid = (booking.payments || []).reduce((sum, payment) => {
      const amount = parseFloat(payment.amount || 0);
      return payment.payment_type === 'refund' ? sum - amount : sum + amount;
    }, 0);

    const normalizedTotal = Number(itemsTotal.toFixed(2));
    const normalizedPaid = Number(netPaid.toFixed(2));
    const normalizedRemaining = Number(Math.max(normalizedTotal - normalizedPaid, 0).toFixed(2));

    await booking.update({
      total_amount: normalizedTotal,
      advance_amount: normalizedPaid,
      remaining_amount: normalizedRemaining
    });
  }
}

async function main() {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('Connected.');

    console.log('Preparing legacy tables...');
    await prepareLegacyTables();
    console.log('Legacy tables prepared.');

    console.log('Repairing schema...');
    await sequelize.sync({ alter: true });
    console.log('Schema is aligned with models.');

    console.log('Resetting demo users...');
    await ensureDemoUsers();
    console.log('Demo users are ready.');

    console.log('Recalculating booking totals...');
    await syncBookingTotals();
    console.log('Booking totals updated.');

    console.log('\nLogin credentials:');
    console.log('admin@weddinghall.com / admin123');
    console.log('owner@weddinghall.com / owner123');
    console.log('staff@weddinghall.com / staff123');

    process.exit(0);
  } catch (error) {
    console.error('Database repair failed:', error);
    process.exit(1);
  }
}

main();
