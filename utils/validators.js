const Joi = require('joi');

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
  name: Joi.string().min(2).max(255).required(),
  phone: Joi.string().max(20).allow(null, ''),
  role: Joi.string().valid('manager', 'admin', 'owner').default('manager')
});

const updateUserSchema = Joi.object({
  name: Joi.string().min(2).max(255),
  email: Joi.string().email(),
  phone: Joi.string().max(20).allow(null, ''),
  role: Joi.string().valid('manager', 'admin', 'owner')
}).min(1);

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

const resetUserPasswordSchema = Joi.object({
  newPassword: Joi.string().min(8).required()
});

const hallSchema = Joi.object({
  name: Joi.string().min(2).max(255).required(),
  location: Joi.string().max(500).allow(null, ''),
  type: Joi.string().valid('marquee', 'banquet', 'hall').required(),
  capacity: Joi.number().integer().min(1).default(500),
  rent: Joi.number().min(0).default(0),
  manager_id: Joi.number().integer().allow(null)
});

const staffSchema = Joi.object({
  name: Joi.string().min(2).max(255).required(),
  age: Joi.number().integer().min(18).max(100).required(),
  cnic: Joi.string().max(30).required(),
  photo: Joi.string().max(500).allow(null, ''),
  joining_date: Joi.date().iso().required(),
  email: Joi.string().email().allow(null, ''),
  phone: Joi.string().max(30).required(),
  password: Joi.string().min(8).optional(),
  salary: Joi.number().min(0).required(),
  staff_type: Joi.string().valid(
    'waiter',
    'caterer',
    'cleaner',
    'security',
    'reception_staff',
    'decoration_staff',
    'kitchen_staff',
    'electrician',
    'sound_staff',
    'event_coordinator'
  ).required(),
  assigned_hall_id: Joi.number().integer().allow(null),
  address: Joi.string().allow(null, '')
});

const staffUpdateSchema = Joi.object({
  name: Joi.string().min(2).max(255),
  age: Joi.number().integer().min(18).max(100),
  cnic: Joi.string().max(30),
  photo: Joi.string().max(500).allow(null, ''),
  joining_date: Joi.date().iso(),
  email: Joi.string().email().allow(null, ''),
  phone: Joi.string().max(30),
  salary: Joi.number().min(0),
  staff_type: Joi.string().valid(
    'waiter',
    'caterer',
    'cleaner',
    'security',
    'reception_staff',
    'decoration_staff',
    'kitchen_staff',
    'electrician',
    'sound_staff',
    'event_coordinator'
  ),
  assigned_hall_id: Joi.number().integer().allow(null),
  address: Joi.string().allow(null, '')
}).min(1);

const bookingItemSchema = Joi.object({
  item_name: Joi.string().required(),
  item_type: Joi.string().valid('venue_rent', 'guest_count', 'entry_package', 'stage_decoration', 'sound_system', 'catering', 'custom').required(),
  quantity: Joi.number().integer().min(1).default(1),
  unit_price: Joi.number().min(0).required(),
  total_price: Joi.number().min(0).required()
});

const eventTimePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

const validateEventTimes = (value, helpers) => {
  if (value.event_start_time && value.event_end_time && value.event_end_time <= value.event_start_time) {
    return helpers.message({ custom: 'End time must be after start time' });
  }
  return value;
};

const bookingSchema = Joi.object({
  hall_id: Joi.number().integer().required(),
  customer_name: Joi.string().min(2).max(255).required(),
  host_name: Joi.string().max(255).allow(null, ''),
  email: Joi.string().email().allow(null, ''),
  phone: Joi.string().max(20).required(),
  address: Joi.string().allow(null, ''),
  event_date: Joi.date().iso().required(),
  event_start_time: Joi.string().pattern(eventTimePattern).required(),
  event_end_time: Joi.string().pattern(eventTimePattern).required(),
  guest_count: Joi.number().integer().min(0).default(0),
  advance_amount: Joi.number().min(0).default(0),
  notes: Joi.string().allow(null, ''),
  items: Joi.array().items(bookingItemSchema).default([])
}).custom(validateEventTimes, 'event time ordering');

const updateBookingSchema = Joi.object({
  hall_id: Joi.number().integer(),
  customer_name: Joi.string().min(2).max(255),
  host_name: Joi.string().max(255).allow(null, ''),
  email: Joi.string().email().allow(null, ''),
  phone: Joi.string().max(20),
  address: Joi.string().allow(null, ''),
  event_date: Joi.date().iso(),
  event_start_time: Joi.string().pattern(eventTimePattern),
  event_end_time: Joi.string().pattern(eventTimePattern),
  guest_count: Joi.number().integer().min(0),
  advance_amount: Joi.number().min(0),
  status: Joi.string().valid('pending', 'completed', 'cancelled'),
  notes: Joi.string().allow(null, ''),
  items: Joi.array().items(bookingItemSchema)
}).custom(validateEventTimes, 'event time ordering');

const paymentSchema = Joi.object({
  booking_id: Joi.number().integer().required(),
  amount: Joi.number().min(0).required(),
  payment_type: Joi.string().valid('advance', 'partial', 'returned_money').required(),
  payment_method: Joi.string().valid('cash', 'bank_transfer', 'card', 'other').default('cash'),
  payment_date: Joi.date().iso().required()
});

const validate = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
    if (error) {
      const errors = error.details.map((detail) => ({
        field: detail.path.join('.'),
        message: detail.message
      }));
      return res.status(400).json({ success: false, errors });
    }
    req.body = value;
    next();
  };
};

const serviceSchema = Joi.object({
  name: Joi.string().min(2).max(255).required(),
  service_type: Joi.string().valid(
    'venue_rent',
    'guest_count',
    'entry_package',
    'stage_decoration',
    'sound_system',
    'catering',
    'custom'
  ).default('custom'),
  description: Joi.string().allow(null, ''),
  price: Joi.number().min(0).required(),
  status: Joi.string().valid('active', 'inactive').default('active')
});

const serviceUpdateSchema = Joi.object({
  name: Joi.string().min(2).max(255),
  service_type: Joi.string().valid(
    'venue_rent',
    'guest_count',
    'entry_package',
    'stage_decoration',
    'sound_system',
    'catering',
    'custom'
  ),
  description: Joi.string().allow(null, ''),
  price: Joi.number().min(0),
  status: Joi.string().valid('active', 'inactive')
}).min(1);

module.exports = {
  registerSchema,
  updateUserSchema,
  loginSchema,
  resetUserPasswordSchema,
  hallSchema,
  staffSchema,
  staffUpdateSchema,
  bookingSchema,
  updateBookingSchema,
  paymentSchema,
  serviceSchema,
  serviceUpdateSchema,
  validate
};
