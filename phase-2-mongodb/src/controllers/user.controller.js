const mongoose = require('mongoose');
const User = require('../models/User.model');
const Skill = require('../models/Skill.model');
const Review = require('../models/Review.model');
const Contract = require('../models/Contract.model');
const Gig = require('../models/Gig.model');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { hashPassword } = require('../utils/password.util');
const {
  ensureObjectId,
  ensureObjectIdArray,
  requireNonEmptyString,
  validateEmail,
  validatePassword,
  validateNonNegativeNumber,
  validateEnumValue,
} = require('../utils/validation.util');
const {
  escapeRegex,
  parsePagination,
  parseSort,
  buildPaginationMeta,
} = require('../utils/query.util');

const USER_SORT_MAP = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  name_asc: { name: 1 },
  rate_asc: { hourlyRate: 1 },
  rate_desc: { hourlyRate: -1 },
};

async function ensureSkillsExist(skillIds) {
  if (!skillIds || skillIds.length === 0) {
    return;
  }
  const found = await Skill.find({ _id: { $in: skillIds } }).select('_id');
  if (found.length !== skillIds.length) {
    throw new ApiError(400, 'One or more provided skill IDs do not exist');
  }
}

async function getUserRatingSummary(userId) {
  const objectId = new mongoose.Types.ObjectId(userId);
  const [agg] = await Review.aggregate([
    { $match: { reviewee: objectId } },
    {
      $group: {
        _id: '$reviewee',
        avgRating: { $avg: '$rating' },
        totalReviews: { $sum: 1 },
      },
    },
  ]);

  return {
    avgRating: agg ? Math.round(agg.avgRating * 100) / 100 : 0,
    totalReviews: agg ? agg.totalReviews : 0,
  };
}

// GET /api/v1/users (Public directory with search, filter, sort, paginate)
// Admins also see email/isActive; public sees safe public profile fields.
const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { sortSpec } = parseSort(req.query.sort, USER_SORT_MAP, 'newest');

  const filter = {};
  if (req.query.role) {
    filter.role = validateEnumValue(req.query.role, ['admin', 'client', 'freelancer'], 'role');
  }
  if (req.query.search && String(req.query.search).trim() !== '') {
    const regex = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
    filter.$or = [{ name: regex }, { bio: regex }];
  }
  if (req.query.skillId) {
    filter.skills = ensureObjectId(String(req.query.skillId), 'skillId');
  }
  if (req.query.minRate !== undefined && req.query.minRate !== '') {
    filter.hourlyRate = {
      ...(filter.hourlyRate || {}),
      $gte: validateNonNegativeNumber(req.query.minRate, 'minRate'),
    };
  }
  if (req.query.maxRate !== undefined && req.query.maxRate !== '') {
    filter.hourlyRate = {
      ...(filter.hourlyRate || {}),
      $lte: validateNonNegativeNumber(req.query.maxRate, 'maxRate'),
    };
  }
  if (req.query.isActive !== undefined && req.user?.role === 'admin') {
    filter.isActive = req.query.isActive === 'true';
  } else if (req.user?.role !== 'admin') {
    filter.isActive = true;
  }

  const projection =
    req.user?.role === 'admin'
      ? '-passwordHash'
      : 'name role bio hourlyRate skills avatarPath createdAt';

  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .select(projection)
      .populate('skills', 'name')
      .sort(sortSpec)
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    success: true,
    data: {
      users,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

// GET /api/v1/users/:id
const getUserById = asyncHandler(async (req, res) => {
  const userId = ensureObjectId(req.params.id, 'User ID');
  const isAdminOrSelf =
    req.user && (req.user.role === 'admin' || req.user._id.toString() === userId);

  const projection = isAdminOrSelf
    ? '-passwordHash'
    : 'name role bio hourlyRate skills avatarPath createdAt';

  const user = await User.findById(userId).select(projection).populate('skills', 'name');
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const ratingSummary = await getUserRatingSummary(userId);

  res.status(200).json({
    success: true,
    data: {
      user: {
        ...user.toJSON(),
        ratingSummary,
      },
    },
  });
});

// POST /api/v1/users (Admin creates user)
const createUser = asyncHandler(async (req, res) => {
  const name = requireNonEmptyString(req.body.name, 'Name', { min: 2, max: 100 });
  const email = validateEmail(req.body.email);
  const password = validatePassword(req.body.password);
  const role = validateEnumValue(req.body.role, ['admin', 'client', 'freelancer'], 'role');
  const bio = typeof req.body.bio === 'string' ? req.body.bio.trim() : '';
  const hourlyRate =
    req.body.hourlyRate !== undefined
      ? validateNonNegativeNumber(req.body.hourlyRate, 'hourlyRate')
      : 0;
  const skillIds = ensureObjectIdArray(req.body.skills, 'skills') || [];

  await ensureSkillsExist(skillIds);

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
    bio,
    hourlyRate,
    skills: skillIds,
  });

  const populated = await User.findById(user._id).populate('skills', 'name');

  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: { user: populated },
  });
});

// PUT /api/v1/users/me (Current user updates own profile)
const updateMe = asyncHandler(async (req, res) => {
  const updates = {};

  if (req.body.role !== undefined || req.body.isActive !== undefined) {
    throw new ApiError(403, 'You cannot change your own role or active status');
  }
  if (req.body.name !== undefined) {
    updates.name = requireNonEmptyString(req.body.name, 'Name', { min: 2, max: 100 });
  }
  if (req.body.bio !== undefined) {
    if (typeof req.body.bio !== 'string') {
      throw new ApiError(400, 'Bio must be a string');
    }
    updates.bio = req.body.bio.trim();
  }
  if (req.body.hourlyRate !== undefined) {
    updates.hourlyRate = validateNonNegativeNumber(req.body.hourlyRate, 'hourlyRate');
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'Provide at least one profile field to update');
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, {
    returnDocument: 'after',
    runValidators: true,
  }).populate('skills', 'name');

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  });
});

// PUT /api/v1/users/:id (Owner or Admin)
const updateUser = asyncHandler(async (req, res) => {
  const userId = ensureObjectId(req.params.id, 'User ID');
  const isAdmin = req.user.role === 'admin';
  const isSelf = req.user._id.toString() === userId;

  if (!isAdmin && !isSelf) {
    throw new ApiError(403, 'Access denied. You can only update your own profile');
  }

  const updates = {};
  if (req.body.name !== undefined) {
    updates.name = requireNonEmptyString(req.body.name, 'Name', { min: 2, max: 100 });
  }
  if (req.body.bio !== undefined) {
    if (typeof req.body.bio !== 'string') {
      throw new ApiError(400, 'Bio must be a string');
    }
    updates.bio = req.body.bio.trim();
  }
  if (req.body.hourlyRate !== undefined) {
    updates.hourlyRate = validateNonNegativeNumber(req.body.hourlyRate, 'hourlyRate');
  }
  if (req.body.role !== undefined || req.body.isActive !== undefined) {
    if (!isAdmin) {
      throw new ApiError(403, 'Only admins can modify role or active status');
    }
    if (req.body.role !== undefined) {
      updates.role = validateEnumValue(req.body.role, ['admin', 'client', 'freelancer'], 'role');
    }
    if (req.body.isActive !== undefined) {
      if (typeof req.body.isActive !== 'boolean') {
        throw new ApiError(400, 'isActive must be a boolean');
      }
      updates.isActive = req.body.isActive;
    }
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'Provide at least one field to update');
  }

  const user = await User.findByIdAndUpdate(userId, updates, {
    returnDocument: 'after',
    runValidators: true,
  }).populate('skills', 'name');

  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  res.status(200).json({
    success: true,
    message: 'User updated successfully',
    data: { user },
  });
});

// DELETE /api/v1/users/:id (Admin only; blocks deletion if linked to gigs/contracts)
const deleteUser = asyncHandler(async (req, res) => {
  const userId = ensureObjectId(req.params.id, 'User ID');

  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const [hasContracts, hasGigs] = await Promise.all([
    Contract.exists({ $or: [{ client: userId }, { freelancer: userId }] }),
    Gig.exists({ client: userId }),
  ]);

  if (hasContracts || hasGigs) {
    throw new ApiError(
      409,
      'Cannot delete user with existing gigs or contracts; deactivate the account instead'
    );
  }

  await user.deleteOne();

  res.status(200).json({
    success: true,
    message: 'User deleted successfully',
  });
});

// --- Freelancer Skills ---

const getMySkills = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('skills').populate('skills', 'name');
  res.status(200).json({
    success: true,
    data: { skills: user.skills },
  });
});

const addMySkills = asyncHandler(async (req, res) => {
  const skillIds = ensureObjectIdArray(req.body.skillIds || req.body.skills, 'skillIds');
  if (!skillIds || skillIds.length === 0) {
    throw new ApiError(400, 'Provide at least one skill ID in skillIds');
  }
  await ensureSkillsExist(skillIds);

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $addToSet: { skills: { $each: skillIds } } },
    { returnDocument: 'after' }
  ).populate('skills', 'name');

  res.status(200).json({
    success: true,
    message: 'Skills added to profile',
    data: { skills: user.skills },
  });
});

const replaceMySkills = asyncHandler(async (req, res) => {
  const skillIds = ensureObjectIdArray(req.body.skillIds ?? req.body.skills, 'skillIds');
  if (skillIds === undefined) {
    throw new ApiError(400, 'skillIds array is required');
  }
  await ensureSkillsExist(skillIds);

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { skills: skillIds } },
    { returnDocument: 'after' }
  ).populate('skills', 'name');

  res.status(200).json({
    success: true,
    message: 'Skills replaced successfully',
    data: { skills: user.skills },
  });
});

const removeMySkill = asyncHandler(async (req, res) => {
  const skillId = ensureObjectId(req.params.skillId, 'Skill ID');

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $pull: { skills: skillId } },
    { returnDocument: 'after' }
  ).populate('skills', 'name');

  res.status(200).json({
    success: true,
    message: 'Skill removed from profile',
    data: { skills: user.skills },
  });
});

module.exports = {
  ensureSkillsExist,
  listUsers,
  getUserById,
  createUser,
  updateMe,
  updateUser,
  deleteUser,
  getMySkills,
  addMySkills,
  replaceMySkills,
  removeMySkill,
};
