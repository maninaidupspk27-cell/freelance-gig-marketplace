const ApiError = require('../utils/apiError.util');
const { env } = require('../config/env');

function notFoundHandler(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || null;

  // Invalid JSON sent by client
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON payload';
    details = null;
  }

  // Request body too large
  if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request payload is too large';
    details = null;
  }

  // Hide internal details for unexpected server errors
  if (statusCode >= 500 && env.isProduction) {
    message = 'Internal server error';
    details = null;
  }

  const response = {
    success: false,
    error: {
      message,
      ...(details ? { details } : {}),
    },
  };

  if (!env.isProduction && statusCode >= 500 && err.stack) {
    response.error.stack = err.stack;
  }

  res.status(statusCode).json(response);
}

module.exports = { notFoundHandler, errorHandler };
