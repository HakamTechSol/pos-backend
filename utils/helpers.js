const jwt = require('jsonwebtoken');
const { jwt: jwtConfig } = require('../config/jwt');

const generateToken = (userId, role, tokenVersion) => {
  return jwt.sign(
    { id: userId, role, token_version: tokenVersion },
    jwtConfig.secret,
    { expiresIn: jwtConfig.expiresIn }
  );
};

const generateRefreshToken = (userId, tokenVersion) => {
  return jwt.sign(
    { id: userId, type: 'refresh', token_version: tokenVersion },
    jwtConfig.secret,
    { expiresIn: jwtConfig.refreshExpiresIn }
  );
};

const verifyToken = (token) => {
  return jwt.verify(token, jwtConfig.secret);
};

const formatCurrency = (amount) => {
  return parseFloat(amount).toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const formatDate = (date) => {
  return new Date(date).toISOString().split('T')[0];
};

const formatDateTime = (date) => {
  return new Date(date).toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const calculateTotal = (items) => {
  return items.reduce((sum, item) => {
    return sum + (parseFloat(item.quantity) * parseFloat(item.unit_price));
  }, 0);
};

const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const isValidPhone = (phone) => {
  const phoneRegex = /^[\d\s\-\+\(\)]{10,20}$/;
  return phoneRegex.test(phone);
};

const paginate = (page = 1, limit = 10) => {
  const offset = (page - 1) * limit;
  return { limit: parseInt(limit), offset: parseInt(offset) };
};

const escapeLike = (input) => {
  if (typeof input !== 'string') return '';
  return input.replace(/[%_\\]/g, '\\$&');
};

module.exports = {
  generateToken,
  generateRefreshToken,
  verifyToken,
  formatCurrency,
  formatDate,
  formatDateTime,
  calculateTotal,
  isValidEmail,
  isValidPhone,
  paginate,
  escapeLike
};
