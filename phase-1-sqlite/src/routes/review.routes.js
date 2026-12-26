const express = require('express');
const {
  listReviews,
  getReviewById,
  updateReview,
  deleteReview,
} = require('../controllers/review.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

// Public reads
router.get('/', listReviews);
router.get('/:id', getReviewById);

// Protected reviewer-owner or admin mutations
router.put('/:id', authenticate, updateReview);
router.delete('/:id', authenticate, deleteReview);

module.exports = router;
