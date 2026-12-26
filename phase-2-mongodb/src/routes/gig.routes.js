const express = require('express');
const {
  listGigs,
  getGigById,
  createGig,
  updateGig,
  cancelGig,
  deleteGig,
} = require('../controllers/gig.controller');
const { createBid, listBidsForGig } = require('../controllers/bid.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

// Public gig browsing (search, filter, sort, paginate, populate)
router.get('/', listGigs);
router.get('/:id', getGigById);

// Client creates gigs; owner client or admin updates/cancels/deletes
router.post('/', authenticate, authorize('client'), createGig);
router.put('/:id', authenticate, authorize('client', 'admin'), updateGig);
router.patch('/:id/cancel', authenticate, authorize('client', 'admin'), cancelGig);
router.delete('/:id', authenticate, authorize('client', 'admin'), deleteGig);

// Nested bid routes
router.post('/:gigId/bids', authenticate, authorize('freelancer'), createBid);
router.get('/:gigId/bids', authenticate, authorize('client', 'admin'), listBidsForGig);

module.exports = router;
