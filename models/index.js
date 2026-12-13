const User = require('./User');
const Property = require('./Property');
const Hall = Property;
const Staff = require('./Staff');
const Booking = require('./Booking');
const BookingItem = require('./BookingItem');
const Payment = require('./Payment');
const Document = require('./Document');
const Upload = require('./Upload');
const AuditLog = require('./AuditLog');
const Notification = require('./Notification');
const Setting = require('./Setting');
const Service = require('./Service');

User.hasMany(Property, { foreignKey: 'owner_id', as: 'ownedProperties' });
Property.belongsTo(User, { foreignKey: 'owner_id', as: 'owner' });

User.hasMany(Property, { foreignKey: 'manager_id', as: 'managedProperties' });
Property.belongsTo(User, { foreignKey: 'manager_id', as: 'manager' });

User.hasMany(Staff, { foreignKey: 'created_by', as: 'staffMembers' });
Staff.belongsTo(User, { foreignKey: 'created_by', as: 'createdBy' });

Property.hasMany(Staff, { foreignKey: 'assigned_hall_id', as: 'staffMembers' });
Staff.belongsTo(Property, { foreignKey: 'assigned_hall_id', as: 'assignedHall' });

User.hasMany(Booking, { foreignKey: 'created_by', as: 'bookings' });
Booking.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

Property.hasMany(Booking, { foreignKey: 'hall_id', as: 'bookings' });
Booking.belongsTo(Property, { foreignKey: 'hall_id', as: 'hall' });

Booking.hasMany(BookingItem, { foreignKey: 'booking_id', as: 'items' });
BookingItem.belongsTo(Booking, { foreignKey: 'booking_id', as: 'booking' });

Booking.hasMany(Payment, { foreignKey: 'booking_id', as: 'payments' });
Payment.belongsTo(Booking, { foreignKey: 'booking_id', as: 'booking' });

User.hasMany(Payment, { foreignKey: 'created_by', as: 'userPayments' });
Payment.belongsTo(User, { foreignKey: 'created_by', as: 'collectedBy' });

Booking.hasMany(Document, { foreignKey: 'booking_id', as: 'documents' });
Document.belongsTo(Booking, { foreignKey: 'booking_id', as: 'booking' });

Booking.hasMany(Upload, { foreignKey: 'booking_id', as: 'uploads' });
Upload.belongsTo(Booking, { foreignKey: 'booking_id', as: 'booking' });

User.hasMany(Upload, { foreignKey: 'uploaded_by', as: 'userUploads' });
Upload.belongsTo(User, { foreignKey: 'uploaded_by', as: 'uploader' });

User.hasMany(AuditLog, { foreignKey: 'user_id', as: 'auditLogs' });
AuditLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

User.hasMany(Notification, { foreignKey: 'user_id', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

module.exports = {
  User,
  Property,
  Hall,
  Staff,
  Booking,
  BookingItem,
  Payment,
  Document,
  Upload,
  AuditLog,
  Notification,
  Setting,
  Service
};
