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

router.get('/my', authenticate, authorize('freelancer'), listMyBids);
router.get('/', authenticate, authorize('admin'), listAllBids);
router.get('/:id', authenticate, getBidById);

router.put('/:id', authenticate, authorize('freelancer'), updateBid);
router.patch('/:id/withdraw', authenticate, authorize('freelancer'), withdrawBid);
router.delete('/:id', authenticate, authorize('freelancer', 'admin'), deleteBid);

router.patch('/:id/accept', authenticate, authorize('client'), acceptBid);
router.patch('/:id/reject', authenticate, authorize('client'), rejectBid);

module.exports = router;
