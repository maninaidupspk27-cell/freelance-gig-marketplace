const express = require('express');
const {
  listUsers,
  getUserById,
  createUser,
  updateMe,
  updateUser,
  deleteUser,
  getMySkills,
  addMySkills,
  replaceMySkills,
  removeMySkill,
} = require('../controllers/user.controller');
const { listReviewsForUser } = require('../controllers/review.controller');
const { authenticate, optionalAuthenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

// Self-service profile & freelancer skills (must come BEFORE /:id)
router.put('/me', authenticate, updateMe);
router.get('/me/skills', authenticate, authorize('freelancer'), getMySkills);
router.post('/me/skills', authenticate, authorize('freelancer'), addMySkills);
router.put('/me/skills', authenticate, authorize('freelancer'), replaceMySkills);
router.delete('/me/skills/:skillId', authenticate, authorize('freelancer'), removeMySkill);

// Directory & Admin create
router.get('/', optionalAuthenticate, listUsers);
router.post('/', authenticate, authorize('admin'), createUser);

// Nested user reviews
router.get('/:userId/reviews', listReviewsForUser);

// Single user operations
router.get('/:id', optionalAuthenticate, getUserById);
router.put('/:id', authenticate, updateUser);
router.delete('/:id', authenticate, authorize('admin'), deleteUser);

module.exports = router;
