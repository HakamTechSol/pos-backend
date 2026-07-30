const { ROLES } = require('../utils/constants');

const checkRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Insufficient permissions.'
      });
    }

    next();
  };
};

const requireOwner = checkRole(ROLES.OWNER);
const requireManager = checkRole(ROLES.MANAGER);
const requireOwnerOrManager = checkRole(ROLES.OWNER, ROLES.MANAGER);

module.exports = { checkRole, requireOwner, requireManager, requireOwnerOrManager };
