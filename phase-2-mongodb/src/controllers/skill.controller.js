const Skill = require('../models/Skill.model');
const User = require('../models/User.model');
const Gig = require('../models/Gig.model');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { ensureObjectId, requireNonEmptyString } = require('../utils/validation.util');
const {
  escapeRegex,
  parsePagination,
  parseSort,
  buildPaginationMeta,
} = require('../utils/query.util');

const SKILL_SORT_MAP = {
  name_asc: { name: 1 },
  name_desc: { name: -1 },
  newest: { createdAt: -1 },
};

const listSkills = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20 });
  const { sortSpec } = parseSort(req.query.sort, SKILL_SORT_MAP, 'name_asc');

  const filter = {};
  if (req.query.search && String(req.query.search).trim() !== '') {
    filter.name = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
  }

  const [total, skills] = await Promise.all([
    Skill.countDocuments(filter),
    Skill.find(filter).sort(sortSpec).skip(skip).limit(limit),
  ]);

  res.status(200).json({
    success: true,
    data: {
      skills,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const getSkillById = asyncHandler(async (req, res) => {
  const skillId = ensureObjectId(req.params.id, 'Skill ID');
  const skill = await Skill.findById(skillId);
  if (!skill) {
    throw new ApiError(404, 'Skill not found');
  }

  const [freelancerCount, gigCount] = await Promise.all([
    User.countDocuments({ skills: skillId }),
    Gig.countDocuments({ skills: skillId }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      skill: {
        ...skill.toJSON(),
        freelancerCount,
        gigCount,
      },
    },
  });
});

const createSkill = asyncHandler(async (req, res) => {
  const name = requireNonEmptyString(req.body.name, 'Skill name', { min: 1, max: 60 });
  const skill = await Skill.create({ name });

  res.status(201).json({
    success: true,
    message: 'Skill created successfully',
    data: { skill },
  });
});

const updateSkill = asyncHandler(async (req, res) => {
  const skillId = ensureObjectId(req.params.id, 'Skill ID');
  const name = requireNonEmptyString(req.body.name, 'Skill name', { min: 1, max: 60 });

  const skill = await Skill.findById(skillId);
  if (!skill) {
    throw new ApiError(404, 'Skill not found');
  }

  skill.name = name;
  await skill.save();

  res.status(200).json({
    success: true,
    message: 'Skill updated successfully',
    data: { skill },
  });
});

const deleteSkill = asyncHandler(async (req, res) => {
  const skillId = ensureObjectId(req.params.id, 'Skill ID');

  const deleted = await Skill.findByIdAndDelete(skillId);
  if (!deleted) {
    throw new ApiError(404, 'Skill not found');
  }

  // Pull deleted skill references from users and gigs so references stay clean.
  await Promise.all([
    User.updateMany({ skills: skillId }, { $pull: { skills: skillId } }),
    Gig.updateMany({ skills: skillId }, { $pull: { skills: skillId } }),
  ]);

  res.status(200).json({
    success: true,
    message: 'Skill deleted successfully',
  });
});

module.exports = {
  listSkills,
  getSkillById,
  createSkill,
  updateSkill,
  deleteSkill,
};
