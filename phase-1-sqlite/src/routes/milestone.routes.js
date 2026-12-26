const express = require('express');
const {
  getMilestoneById,
  updateMilestone,
  deleteMilestone,
  submitMilestone,
  approveMilestone,
  rejectMilestone,
} = require('../controllers/milestone.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

router.use(authenticate);

router.get('/:id', getMilestoneById);
router.put('/:id', authorize('client', 'admin'), updateMilestone);
router.delete('/:id', authorize('client', 'admin'), deleteMilestone);

// Deliverable workflow
router.post('/:id/submit', authorize('freelancer'), submitMilestone);
router.patch('/:id/approve', authorize('client', 'admin'), approveMilestone);
router.patch('/:id/reject', authorize('client', 'admin'), rejectMilestone);

module.exports = router;
