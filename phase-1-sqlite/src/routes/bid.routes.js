const express = require('express');
const {
  listMyBids,
  listAllBids,
  getBidById,
  updateBid,
  withdrawBid,
  deleteBid,
  acceptBid,
  rejectBid,
} = require('../controllers/bid.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

// Must come before /:id so Express does not treat "my" as an ID.
router.get('/my', authenticate, authorize('freelancer'), listMyBids);

// Admin overview
router.get('/', authenticate, authorize('admin'), listAllBids);

// Single bid view (freelancer owner, gig client owner, or admin)
router.get('/:id', authenticate, getBidById);

// Freelancer actions on own bids
router.put('/:id', authenticate, authorize('freelancer'), updateBid);
router.patch('/:id/withdraw', authenticate, authorize('freelancer'), withdrawBid);
router.delete('/:id', authenticate, authorize('freelancer', 'admin'), deleteBid);

// Client gig-owner actions (ownership verified inside controller)
router.patch('/:id/accept', authenticate, authorize('client'), acceptBid);
router.patch('/:id/reject', authenticate, authorize('client'), rejectBid);

module.exports = router;
