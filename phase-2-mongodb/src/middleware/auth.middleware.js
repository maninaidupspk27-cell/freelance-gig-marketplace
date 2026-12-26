const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { verifyToken } = require('../utils/jwt.util');
const { ensureObjectId } = require('../utils/validation.util');
const User = require('../models/User.model');

const authenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const [scheme, token] = authHeader.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new ApiError(401, 'Authentication required. Provide Authorization: Bearer <token>');
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Token has expired. Please log in again');
    }
    throw new ApiError(401, 'Invalid authentication token');
  }

  if (!decoded || !decoded.id) {
    throw new ApiError(401, 'Invalid authentication token payload');
  }

  ensureObjectId(String(decoded.id), 'token user ID');

  const user = await User.findById(decoded.id).select('-passwordHash');
  if (!user) {
    throw new ApiError(401, 'Account associated with this token no longer exists');
  }
  if (!user.isActive) {
    throw new ApiError(401, 'This account has been deactivated');
  }

  req.user = user;
  next();
});

const optionalAuthenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader) {
    return next();
  }

  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next();
  }

  try {
    const decoded = verifyToken(token);
    if (decoded && decoded.id) {
      ensureObjectId(String(decoded.id), 'token user ID');
      const user = await User.findById(decoded.id).select('-passwordHash');
      if (user && user.isActive) {
        req.user = user;
      }
    }
  } catch (_) {
    // Public routes remain accessible if an optional token is invalid or expired.
  }

  return next();
});

module.exports = { authenticate, optionalAuthenticate };
