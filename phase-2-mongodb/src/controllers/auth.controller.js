const User = require('../models/User.model');
const Gig = require('../models/Gig.model');
const Bid = require('../models/Bid.model');
const Contract = require('../models/Contract.model');
const Milestone = require('../models/Milestone.model');
const Review = require('../models/Review.model');
const Skill = require('../models/Skill.model');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { hashPassword, comparePassword } = require('../utils/password.util');
const { signToken } = require('../utils/jwt.util');
const {
  requireNonEmptyString,
  validateEmail,
  validatePassword,
  validateNonNegativeNumber,
} = require('../utils/validation.util');

const register = asyncHandler(async (req, res) => {
  const name = requireNonEmptyString(req.body.name, 'Name', { min: 2, max: 100 });
  const email = validateEmail(req.body.email);
  const password = validatePassword(req.body.password);

  if (typeof req.body.role !== 'string') {
    throw new ApiError(400, 'Role is required (client or freelancer)');
  }
  const role = req.body.role.trim().toLowerCase();
  if (role === 'admin') {
    throw new ApiError(403, 'Admin accounts cannot be created through public registration');
  }
  if (!['client', 'freelancer'].includes(role)) {
    throw new ApiError(400, 'Role must be either "client" or "freelancer"');
  }

  let bio = '';
  if (req.body.bio !== undefined && req.body.bio !== null) {
    if (typeof req.body.bio !== 'string') {
      throw new ApiError(400, 'Bio must be a string');
    }
    bio = req.body.bio.trim();
    if (bio.length > 1000) {
      throw new ApiError(400, 'Bio must be at most 1000 characters long');
    }
  }

  const hourlyRate =
    req.body.hourlyRate !== undefined && req.body.hourlyRate !== ''
      ? validateNonNegativeNumber(req.body.hourlyRate, 'hourlyRate')
      : req.body.hourly_rate !== undefined && req.body.hourly_rate !== ''
        ? validateNonNegativeNumber(req.body.hourly_rate, 'hourly_rate')
        : 0;

  const existing = await User.findOne({ email }).select('_id');
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
    bio,
    hourlyRate,
  });

  const token = signToken({ id: user._id.toString(), role: user.role });

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: {
      token,
      user: user.toJSON(),
    },
  });
});

const login = asyncHandler(async (req, res) => {
  const email = validateEmail(req.body.email);
  if (typeof req.body.password !== 'string' || req.body.password.length === 0) {
    throw new ApiError(400, 'Password is required');
  }

  const user = await User.findOne({ email }).select('+passwordHash').populate('skills', 'name');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const valid = await comparePassword(req.body.password, user.passwordHash);
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'This account has been deactivated');
  }

  const token = signToken({ id: user._id.toString(), role: user.role });

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      token,
      user: user.toJSON(),
    },
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate('skills', 'name');
  res.status(200).json({
    success: true,
    data: { user },
  });
});

const getAdminStatus = asyncHandler(async (req, res) => {
  const [users, skills, gigs, bids, contracts, milestones, reviews] = await Promise.all([
    User.countDocuments(),
    Skill.countDocuments(),
    Gig.countDocuments(),
    Bid.countDocuments(),
    Contract.countDocuments(),
    Milestone.countDocuments(),
    Review.countDocuments(),
  ]);

  res.status(200).json({
    success: true,
    message: 'Admin access verified',
    data: {
      adminId: req.user._id,
      counts: { users, skills, gigs, bids, contracts, milestones, reviews },
    },
  });
});

module.exports = { register, login, getMe, getAdminStatus };
