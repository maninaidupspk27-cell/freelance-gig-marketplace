const express = require('express');
const {
  getMilestoneById,
  updateMilestone,
  deleteMilestone,
  submitMilestone,
  approveMilestone,
  rejectMilestone,
} = require('../controllers/milestone.controller');
const {
  uploadMilestoneDeliverable,
  downloadMilestoneDeliverable,
  deleteMilestoneDeliverable,
} = require('../controllers/file.controller');
const { uploadSingleFile } = require('../middleware/upload.middleware');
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

// Secure deliverable file upload / download / delete
router.post(
  '/:id/deliverable',
  authorize('freelancer'),
  uploadSingleFile('file'),
  uploadMilestoneDeliverable
);
router.get('/:id/deliverable', downloadMilestoneDeliverable);
router.delete('/:id/deliverable', authorize('freelancer', 'admin'), deleteMilestoneDeliverable);

module.exports = router;
