const express = require('express');
const {
  listSkills,
  getSkillById,
  createSkill,
  updateSkill,
  deleteSkill,
} = require('../controllers/skill.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

router.get('/', listSkills);
router.get('/:id', getSkillById);

router.post('/', authenticate, authorize('admin'), createSkill);
router.put('/:id', authenticate, authorize('admin'), updateSkill);
router.delete('/:id', authenticate, authorize('admin'), deleteSkill);

module.exports = router;
