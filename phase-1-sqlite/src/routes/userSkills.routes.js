const express = require('express');
const {
  getMySkills,
  addMySkills,
  replaceMySkills,
  removeMySkill,
} = require('../controllers/skill.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

// Freelancer-only skill management (user_skills junction table)
router.use(authenticate, authorize('freelancer'));

router.get('/', getMySkills);
router.post('/', addMySkills);
router.put('/', replaceMySkills);
router.delete('/:skillId', removeMySkill);

module.exports = router;
