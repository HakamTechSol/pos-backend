const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { requireOwner } = require('../middleware/roleCheck');
const { validate, registerSchema, loginSchema, resetUserPasswordSchema, updateUserSchema } = require('../utils/validators');

router.post('/login', validate(loginSchema), authController.login);
router.get('/me', authenticate, authController.getProfile);
router.put('/profile', authenticate, authController.updateProfile);
router.put('/password', authenticate, requireOwner, authController.changePassword);

router.get('/users', authenticate, requireOwner, authController.getAllUsers);
router.post('/register', authenticate, requireOwner, validate(registerSchema), authController.register);
router.put('/users/:id', authenticate, requireOwner, validate(updateUserSchema), authController.updateUser);
router.put('/users/:id/password', authenticate, requireOwner, validate(resetUserPasswordSchema), authController.setUserPassword);
router.put('/users/:id/toggle-status', authenticate, requireOwner, authController.toggleUserStatus);
router.delete('/users/:id', authenticate, requireOwner, authController.deleteUser);

router.post('/refresh', authController.refresh);
router.post('/logout', authenticate, authController.logout);

module.exports = router;
