const express = require('express');
const { register, login, getMe, getAdminStatus } = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

// Public authentication routes
router.post('/register', register);
router.post('/login', login);

// Protected routes
router.get('/me', authenticate, getMe);
router.get('/admin/status', authenticate, authorize('admin'), getAdminStatus);

module.exports = router;
