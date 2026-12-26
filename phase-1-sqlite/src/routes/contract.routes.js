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
const { listContractFiles } = require('../controllers/file.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

router.use(authenticate);

// Contract CRUD
router.get('/', listContracts);
router.post('/', authorize('admin'), createContract);
router.get('/:id', getContractById);
router.put('/:id', authorize('client', 'admin'), updateContract);
router.patch('/:id/status', authorize('client', 'admin'), updateContractStatus);
router.delete('/:id', authorize('admin'), deleteContract);

// Nested milestone routes inside a contract
router.get('/:contractId/milestones', listMilestonesForContract);
router.post('/:contractId/milestones', authorize('client', 'admin'), createMilestone);

// Nested review routes inside a contract
router.get('/:contractId/reviews', listReviewsForContract);
router.post('/:contractId/reviews', createReviewForContract);

// Deliverable files linked to a contract
router.get('/:contractId/files', listContractFiles);

module.exports = router;
