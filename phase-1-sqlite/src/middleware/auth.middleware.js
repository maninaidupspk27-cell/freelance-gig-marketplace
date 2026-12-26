const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { verifyToken } = require('../utils/jwt.util');
const { getDb } = require('../config/database');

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

  const db = getDb();
  const user = await db.get(
    `SELECT id, name, email, role, bio, hourly_rate, avatar_path, is_active, created_at, updated_at
     FROM users
     WHERE id = ?`,
    [decoded.id]
  );

  if (!user) {
    throw new ApiError(401, 'Account associated with this token no longer exists');
  }

  if (user.is_active !== 1) {
    throw new ApiError(401, 'This account has been deactivated');
  }

  req.user = user;
  next();
});

module.exports = { authenticate };
