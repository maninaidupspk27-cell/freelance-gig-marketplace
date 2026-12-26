const express = require('express');
const {
  listContracts,
  getContractById,
  createContract,
  updateContract,
  updateContractStatus,
  deleteContract,
} = require('../controllers/contract.controller');
const {
  listMilestonesForContract,
  createMilestone,
} = require('../controllers/milestone.controller');
const {
  createReviewForContract,
  listReviewsForContract,
} = require('../controllers/review.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

router.use(authenticate);

router.get('/', listContracts);
router.post('/', authorize('admin'), createContract);
router.get('/:id', getContractById);
router.put('/:id', authorize('client', 'admin'), updateContract);
router.patch('/:id/status', authorize('client', 'admin'), updateContractStatus);
router.delete('/:id', authorize('admin'), deleteContract);

router.get('/:contractId/milestones', listMilestonesForContract);
router.post('/:contractId/milestones', authorize('client', 'admin'), createMilestone);

router.get('/:contractId/reviews', listReviewsForContract);
router.post('/:contractId/reviews', createReviewForContract);

module.exports = router;
