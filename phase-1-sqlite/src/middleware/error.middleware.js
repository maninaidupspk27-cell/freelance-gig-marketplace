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

  // SQLite constraint errors (UNIQUE, FOREIGN KEY, CHECK, NOT NULL)
  if (err.code === 'SQLITE_CONSTRAINT' || err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    if (err.message && err.message.includes('UNIQUE')) {
      statusCode = 409;
      message = 'A record with the provided unique value already exists';
    } else if (err.message && err.message.includes('FOREIGN KEY')) {
      statusCode = 400;
      message = 'Referenced record does not exist or cannot be modified due to existing links';
    } else {
      statusCode = 400;
      message = 'Database constraint validation failed';
    }
    details = null;
  }

  // JWT errors if bubbled to the global handler
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
    details = null;
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token has expired. Please log in again';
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
