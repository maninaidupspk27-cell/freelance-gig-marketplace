const mongoose = require('mongoose');
const ApiError = require('./apiError.util');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function ensureObjectId(value, fieldName = 'ID') {
  if (typeof value !== 'string' || !mongoose.Types.ObjectId.isValid(value)) {
    throw new ApiError(400, `Invalid ${fieldName}`);
  }
  return value;
}

function ensureObjectIdArray(rawIds, fieldName = 'skillIds') {
  if (rawIds === undefined || rawIds === null) {
    return undefined;
  }
  if (!Array.isArray(rawIds)) {
    throw new ApiError(400, `${fieldName} must be an array of valid IDs`);
  }
  if (rawIds.length > 25) {
    throw new ApiError(400, `${fieldName} cannot contain more than 25 items`);
  }
  const unique = new Set();
  for (const id of rawIds) {
    unique.add(ensureObjectId(String(id), `${fieldName} item`));
  }
  return Array.from(unique);
}

function requireNonEmptyString(value, fieldName, { min = 1, max = 5000 } = {}) {
  if (typeof value !== 'string') {
    throw new ApiError(400, `${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw new ApiError(400, `${fieldName} must be at least ${min} characters long`);
  }
  if (trimmed.length > max) {
    throw new ApiError(400, `${fieldName} must be at most ${max} characters long`);
  }
  return trimmed;
}

function validateEmail(email) {
  const normalized = requireNonEmptyString(email, 'Email', { min: 5, max: 254 }).toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    throw new ApiError(400, 'Please provide a valid email address');
  }
  return normalized;
}

function validatePassword(password) {
  if (typeof password !== 'string') {
    throw new ApiError(400, 'Password must be a string');
  }
  if (password.length < 8 || password.length > 72) {
    throw new ApiError(400, 'Password must be between 8 and 72 characters long');
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new ApiError(400, 'Password must contain at least one letter and one number');
  }
  return password;
}

function validatePositiveNumber(value, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new ApiError(400, `${fieldName} must be a positive number`);
  }
  return num;
}

function validateNonNegativeNumber(value, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new ApiError(400, `${fieldName} must be a non-negative number`);
  }
  return num;
}

function validatePositiveInteger(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ApiError(400, `${fieldName} must be a positive integer`);
  }
  return num;
}

function validateOptionalDate(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new ApiError(400, `${fieldName} must be in YYYY-MM-DD format`);
  }
  const normalized = value.trim();
  if (!DATE_REGEX.test(normalized)) {
    throw new ApiError(400, `${fieldName} must be in YYYY-MM-DD format`);
  }
  const [y, m, d] = normalized.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() + 1 !== m ||
    parsed.getUTCDate() !== d
  ) {
    throw new ApiError(400, `${fieldName} is not a valid calendar date`);
  }
  return parsed;
}

function validateRating(value, fieldName = 'Rating') {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    throw new ApiError(400, `${fieldName} must be an integer between 1 and 5`);
  }
  return num;
}

function validateEnumValue(value, allowed, fieldName) {
  if (typeof value !== 'string') {
    throw new ApiError(400, `${fieldName} must be one of: ${allowed.join(', ')}`);
  }
  const normalized = value.trim().toLowerCase();
  if (!allowed.includes(normalized)) {
    throw new ApiError(400, `${fieldName} must be one of: ${allowed.join(', ')}`);
  }
  return normalized;
}

module.exports = {
  ensureObjectId,
  ensureObjectIdArray,
  requireNonEmptyString,
  validateEmail,
  validatePassword,
  validatePositiveNumber,
  validateNonNegativeNumber,
  validatePositiveInteger,
  validateOptionalDate,
  validateRating,
  validateEnumValue,
};
