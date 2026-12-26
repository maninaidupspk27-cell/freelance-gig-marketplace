const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Access denied. Required role: ${allowedRoles.join(' or ')}`
        )
      );
    }
    return next();
  };
}

function authorizeOwnerOrAdmin(getOwnerId) {
  return asyncHandler(async (req, res, next) => {
    if (!req.user) {
      throw new ApiError(401, 'Authentication required');
    }
    if (req.user.role === 'admin') {
      return next();
    }
    const ownerId = await getOwnerId(req);
    if (ownerId === null || ownerId === undefined) {
      throw new ApiError(404, 'Resource not found');
    }
    if (Number(ownerId) !== Number(req.user.id)) {
      throw new ApiError(403, 'Access denied. You do not own this resource');
    }
    return next();
  });
}

module.exports = {
  authorize,
  authorizeOwnerOrAdmin,
};
