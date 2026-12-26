const express = require('express');
const {
  listReviews,
  getReviewById,
  updateReview,
  deleteReview,
} = require('../controllers/review.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', listReviews);
router.get('/:id', getReviewById);

router.put('/:id', authenticate, updateReview);
router.delete('/:id', authenticate, deleteReview);

module.exports = router;
