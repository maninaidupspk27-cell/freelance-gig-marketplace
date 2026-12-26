const ApiError = require('../utils/apiError.util');

function hasDangerousKey(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasDangerousKey(item));
  }
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('$') || key.includes('.')) {
      return true;
    }
    if (hasDangerousKey(value[key])) {
      return true;
    }
  }
  return false;
}

/**
 * Blocks MongoDB operator injection keys (e.g. { "$ne": "" } or dotted paths)
 * in request bodies, query strings, and route params.
 */
function blockNoSqlInjection(req, res, next) {
  if (hasDangerousKey(req.body) || hasDangerousKey(req.query) || hasDangerousKey(req.params)) {
    return next(new ApiError(400, 'Request contains disallowed query operators'));
  }
  return next();
}

module.exports = { blockNoSqlInjection };
