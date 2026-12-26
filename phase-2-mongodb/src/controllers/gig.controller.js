const Gig = require('../models/Gig.model');
const Skill = require('../models/Skill.model');
const Bid = require('../models/Bid.model');
const Contract = require('../models/Contract.model');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { ensureSkillsExist } = require('./user.controller');
const {
  ensureObjectId,
  ensureObjectIdArray,
  requireNonEmptyString,
  validatePositiveNumber,
  validateOptionalDate,
  validateEnumValue,
} = require('../utils/validation.util');
const {
  escapeRegex,
  parsePagination,
  parseSort,
  buildPaginationMeta,
} = require('../utils/query.util');

const GIG_SORT_MAP = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  budget_asc: { budget: 1, _id: -1 },
  budget_desc: { budget: -1, _id: -1 },
  deadline_asc: { deadline: 1, _id: -1 },
};

function assertGigOwnership(gig, user) {
  if (user.role === 'admin') {
    return;
  }
  if (gig.client.toString() !== user._id.toString()) {
    throw new ApiError(403, 'Access denied. You can only modify your own gigs');
  }
}

async function populateGigById(gigId) {
  return Gig.findById(gigId)
    .populate('client', 'name role bio hourlyRate')
    .populate('skills', 'name');
}

const listGigs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { sortSpec } = parseSort(req.query.sort, GIG_SORT_MAP, 'newest');

  const filter = {};

  if (req.query.search && String(req.query.search).trim() !== '') {
    const regex = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
    filter.$or = [{ title: regex }, { description: regex }];
  }

  if (req.query.status) {
    filter.status = validateEnumValue(
      req.query.status,
      ['open', 'in_progress', 'completed', 'cancelled'],
      'status'
    );
  }

  const minBudget =
    req.query.minBudget !== undefined && req.query.minBudget !== ''
      ? validatePositiveNumber(req.query.minBudget, 'minBudget')
      : null;
  const maxBudget =
    req.query.maxBudget !== undefined && req.query.maxBudget !== ''
      ? validatePositiveNumber(req.query.maxBudget, 'maxBudget')
      : null;

  if (minBudget !== null && maxBudget !== null && minBudget > maxBudget) {
    throw new ApiError(400, 'minBudget cannot be greater than maxBudget');
  }
  if (minBudget !== null || maxBudget !== null) {
    filter.budget = {};
    if (minBudget !== null) filter.budget.$gte = minBudget;
    if (maxBudget !== null) filter.budget.$lte = maxBudget;
  }

  if (req.query.clientId) {
    filter.client = ensureObjectId(String(req.query.clientId), 'clientId');
  }

  if (req.query.skillId) {
    filter.skills = ensureObjectId(String(req.query.skillId), 'skillId');
  } else if (req.query.skill && String(req.query.skill).trim() !== '') {
    const skillDoc = await Skill.findOne({
      nameNormalized: String(req.query.skill).trim().toLowerCase(),
    }).select('_id');
    if (!skillDoc) {
      res.status(200).json({
        success: true,
        data: {
          gigs: [],
          pagination: buildPaginationMeta(page, limit, 0),
        },
      });
      return;
    }
    filter.skills = skillDoc._id;
  }

  const [total, gigs] = await Promise.all([
    Gig.countDocuments(filter),
    Gig.find(filter)
      .populate('client', 'name role bio hourlyRate')
      .populate('skills', 'name')
      .sort(sortSpec)
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    success: true,
    data: {
      gigs,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const getGigById = asyncHandler(async (req, res) => {
  const gigId = ensureObjectId(req.params.id, 'Gig ID');
  const gig = await populateGigById(gigId);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }

  const bidCount = await Bid.countDocuments({ gig: gigId });

  res.status(200).json({
    success: true,
    data: {
      gig: {
        ...gig.toJSON(),
        bidCount,
      },
    },
  });
});

const createGig = asyncHandler(async (req, res) => {
  const title = requireNonEmptyString(req.body.title, 'Title', { min: 3, max: 150 });
  const description = requireNonEmptyString(req.body.description, 'Description', {
    min: 10,
    max: 5000,
  });
  const budget = validatePositiveNumber(req.body.budget, 'Budget');
  const deadline = validateOptionalDate(req.body.deadline, 'Deadline');
  const skillIds = ensureObjectIdArray(req.body.skillIds ?? req.body.skills, 'skillIds') || [];

  await ensureSkillsExist(skillIds);

  const created = await Gig.create({
    client: req.user._id,
    title,
    description,
    budget,
    deadline,
    skills: skillIds,
    status: 'open',
  });

  const gig = await populateGigById(created._id);

  res.status(201).json({
    success: true,
    message: 'Gig created successfully',
    data: { gig },
  });
});

const updateGig = asyncHandler(async (req, res) => {
  const gigId = ensureObjectId(req.params.id, 'Gig ID');
  if (req.body.status !== undefined) {
    throw new ApiError(
      400,
      'Gig status cannot be updated directly. Use cancel or the bid/contract workflow'
    );
  }

  const gig = await Gig.findById(gigId);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }
  assertGigOwnership(gig, req.user);

  if (req.user.role !== 'admin' && gig.status !== 'open') {
    throw new ApiError(409, `Only open gigs can be edited (current status: ${gig.status})`);
  }

  let updated = false;
  if (req.body.title !== undefined) {
    gig.title = requireNonEmptyString(req.body.title, 'Title', { min: 3, max: 150 });
    updated = true;
  }
  if (req.body.description !== undefined) {
    gig.description = requireNonEmptyString(req.body.description, 'Description', {
      min: 10,
      max: 5000,
    });
    updated = true;
  }
  if (req.body.budget !== undefined) {
    gig.budget = validatePositiveNumber(req.body.budget, 'Budget');
    updated = true;
  }
  if (req.body.deadline !== undefined) {
    gig.deadline = validateOptionalDate(req.body.deadline, 'Deadline');
    updated = true;
  }
  if (req.body.skillIds !== undefined || req.body.skills !== undefined) {
    const skillIds = ensureObjectIdArray(req.body.skillIds ?? req.body.skills, 'skillIds');
    await ensureSkillsExist(skillIds);
    gig.skills = skillIds;
    updated = true;
  }

  if (!updated) {
    throw new ApiError(400, 'Provide at least one field to update');
  }

  await gig.save();
  const populated = await populateGigById(gigId);

  res.status(200).json({
    success: true,
    message: 'Gig updated successfully',
    data: { gig: populated },
  });
});

const cancelGig = asyncHandler(async (req, res) => {
  const gigId = ensureObjectId(req.params.id, 'Gig ID');
  const gig = await Gig.findById(gigId);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }
  assertGigOwnership(gig, req.user);

  if (gig.status !== 'open') {
    throw new ApiError(409, `Only open gigs can be cancelled (current status: ${gig.status})`);
  }

  gig.status = 'cancelled';
  await gig.save();
  await Bid.updateMany({ gig: gigId, status: 'pending' }, { $set: { status: 'rejected' } });

  const populated = await populateGigById(gigId);

  res.status(200).json({
    success: true,
    message: 'Gig cancelled successfully',
    data: { gig: populated },
  });
});

const deleteGig = asyncHandler(async (req, res) => {
  const gigId = ensureObjectId(req.params.id, 'Gig ID');
  const gig = await Gig.findById(gigId);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }
  assertGigOwnership(gig, req.user);

  const hasContract = await Contract.exists({ gig: gigId });
  if (hasContract) {
    throw new ApiError(409, 'Cannot delete a gig that already has a contract');
  }

  await Promise.all([Bid.deleteMany({ gig: gigId }), gig.deleteOne()]);

  res.status(200).json({
    success: true,
    message: 'Gig deleted successfully',
  });
});

module.exports = {
  listGigs,
  getGigById,
  createGig,
  updateGig,
  cancelGig,
  deleteGig,
};
