const express = require('express');
const {
  listGigs,
  getGigById,
  createGig,
  updateGig,
  cancelGig,
  deleteGig,
  addGigSkills,
  replaceGigSkills,
  removeGigSkill,
} = require('../controllers/gig.controller');
const { createBid, listBidsForGig } = require('../controllers/bid.controller');
const {
  uploadGigAttachment,
  downloadGigAttachment,
  deleteGigAttachment,
} = require('../controllers/file.controller');
const { uploadSingleFile } = require('../middleware/upload.middleware');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

// Public gig browsing
router.get('/', listGigs);
router.get('/:id', getGigById);

// Client creates gigs
router.post('/', authenticate, authorize('client'), createGig);

// Owner client or admin modifies/cancels/deletes gigs (ownership checked inside controller)
router.put('/:id', authenticate, authorize('client', 'admin'), updateGig);
router.patch('/:id/cancel', authenticate, authorize('client', 'admin'), cancelGig);
router.delete('/:id', authenticate, authorize('client', 'admin'), deleteGig);

// Gig skill requirements (gig_skills junction table)
router.post('/:id/skills', authenticate, authorize('client', 'admin'), addGigSkills);
router.put('/:id/skills', authenticate, authorize('client', 'admin'), replaceGigSkills);
router.delete('/:id/skills/:skillId', authenticate, authorize('client', 'admin'), removeGigSkill);

// Gig attachment file handling
router.post(
  '/:id/attachment',
  authenticate,
  authorize('client', 'admin'),
  uploadSingleFile('file'),
  uploadGigAttachment
);
router.get('/:id/attachment', authenticate, downloadGigAttachment);
router.delete('/:id/attachment', authenticate, authorize('client', 'admin'), deleteGigAttachment);

// Nested bid routes for a gig
router.post('/:gigId/bids', authenticate, authorize('freelancer'), createBid);
router.get('/:gigId/bids', authenticate, authorize('client', 'admin'), listBidsForGig);

module.exports = router;
