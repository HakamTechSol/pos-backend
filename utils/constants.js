const ROLES = {
  OWNER: 'owner',
  MANAGER: 'manager',
  HALL_OWNER: 'owner',
  STAFF: 'manager',
  SUPER_ADMIN: 'owner'
};

const BOOKING_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled'
};

const BOOKING_STATE_MACHINE = {
  transitions: {
    [BOOKING_STATUS.PENDING]: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CANCELLED],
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
  FINAL: 'final',
  REFUND: 'refund'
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
