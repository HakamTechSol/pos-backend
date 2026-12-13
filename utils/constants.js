const ROLES = {
  OWNER: 'owner',
  MANAGER: 'manager',
  ADMIN: 'admin'
};

const isOwnerOrAdmin = (role) => role === ROLES.OWNER || role === ROLES.ADMIN;

const isOwner = (role) => role === ROLES.OWNER;
const isManager = (role) => role === ROLES.MANAGER;
const isAdmin = (role) => role === ROLES.ADMIN;

// Legacy roles from older database versions -> current roles
const LEGACY_ROLE_MAP = {
  super_admin: ROLES.ADMIN,
  hall_owner: ROLES.OWNER,
  staff: ROLES.MANAGER
};

const normalizeRole = (role) => LEGACY_ROLE_MAP[role] || role;

// Returns a where-clause scoping records to what the user may access.
// Admin sees everything system-wide.
// Owner sees only their own halls/properties (properties.owner_id).
// Manager sees only halls assigned to them (properties.manager_id).
// For bookings/staff/payments, apply this scope to the joined properties
// (Hall) association so records are scoped through the property relationship.
const getDataScope = (user = {}) => {
  if (isAdmin(user.role)) return {};
  if (isOwner(user.role)) return { owner_id: user.id };
  if (isManager(user.role)) return { manager_id: user.id };
  return {};
};

const BOOKING_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled'
};

const BOOKING_STATE_MACHINE = {
  transitions: {
    [BOOKING_STATUS.PENDING]: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.CANCELLED],
    [BOOKING_STATUS.CONFIRMED]: [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.CANCELLED],
    [BOOKING_STATUS.COMPLETED]: [],
    [BOOKING_STATUS.CANCELLED]: []
  },
  canTransition(from, to) {
    return this.transitions[from]?.includes(to) ?? false;
  },
  isFinal(status) {
    return [BOOKING_STATUS.COMPLETED, BOOKING_STATUS.CANCELLED].includes(status);
  },
  isActive(status) {
    return [BOOKING_STATUS.PENDING, BOOKING_STATUS.CONFIRMED].includes(status);
  }
};

const EVENT_TYPES = {
  DAY: 'day',
  NIGHT: 'night'
};

const HALL_TYPES = {
  MARQUEE: 'marquee',
  BANQUET: 'banquet',
  HALL: 'hall'
};

const PAYMENT_TYPES = {
  ADVANCE: 'advance',
  PARTIAL: 'partial',
  RETURNED_MONEY: 'returned_money'
};

const PAYMENT_METHODS = {
  CASH: 'cash',
  BANK_TRANSFER: 'bank_transfer',
  CARD: 'card',
  OTHER: 'other'
};

const DOCUMENT_TYPES = {
  AGREEMENT: 'agreement',
  RECEIPT: 'receipt',
  INVOICE: 'invoice'
};

const ITEM_TYPES = {
  VENUE_RENT: 'venue_rent',
  GUEST_COUNT: 'guest_count',
  ENTRY_PACKAGE: 'entry_package',
  STAGE_DECORATION: 'stage_decoration',
  SOUND_SYSTEM: 'sound_system',
  CATERING: 'catering',
  CUSTOM: 'custom'
};

const STAFF_TYPES = {
  WAITER: 'waiter',
  CATERER: 'caterer',
  CLEANER: 'cleaner',
  SECURITY: 'security'
};

const NOTIFICATION_TYPES = {
  BOOKING: 'booking',
  PAYMENT: 'payment',
  REMINDER: 'reminder',
  SYSTEM: 'system'
};

const ITEM_TYPE_LABELS = {
  venue_rent: 'Venue Rent',
  guest_count: 'Guest Count',
  entry_package: 'Entry Package',
  stage_decoration: 'Stage / Decoration',
  sound_system: 'Sound System',
  catering: 'Catering',
  custom: 'Custom Item'
};

const HALL_TYPE_LABELS = {
  marquee: 'Marquee',
  banquet: 'Banquet',
  hall: 'Hall'
};

module.exports = {
  ROLES,
  isOwnerOrAdmin,
  isOwner,
  isManager,
  isAdmin,
  normalizeRole,
  getDataScope,
  BOOKING_STATUS,
  BOOKING_STATE_MACHINE,
  EVENT_TYPES,
  HALL_TYPES,
  PAYMENT_TYPES,
  PAYMENT_METHODS,
  DOCUMENT_TYPES,
  ITEM_TYPES,
  STAFF_TYPES,
  NOTIFICATION_TYPES,
  ITEM_TYPE_LABELS,
  HALL_TYPE_LABELS
};
