const ApiError = require('./apiError.util');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PUBLIC_ROLES = ['client', 'freelancer'];
const ALL_ROLES = ['admin', 'client', 'freelancer'];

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

function validatePositiveInteger(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ApiError(400, `${fieldName} must be a positive integer`);
  }
  return num;
}

function validateRegisterInput(body = {}) {
  const name = requireNonEmptyString(body.name, 'Name', { min: 2, max: 100 });
  const email = validateEmail(body.email);
  const password = validatePassword(body.password);

  if (typeof body.role !== 'string') {
    throw new ApiError(400, 'Role is required (client or freelancer)');
  }
  const role = body.role.trim().toLowerCase();

  if (role === 'admin') {
    throw new ApiError(403, 'Admin accounts cannot be created through public registration');
  }
  if (!PUBLIC_ROLES.includes(role)) {
    throw new ApiError(400, 'Role must be either "client" or "freelancer"');
  }

  let bio = '';
  if (body.bio !== undefined && body.bio !== null) {
    if (typeof body.bio !== 'string') {
      throw new ApiError(400, 'Bio must be a string');
    }
    bio = body.bio.trim();
    if (bio.length > 1000) {
      throw new ApiError(400, 'Bio must be at most 1000 characters long');
    }
  }

  let hourlyRate = 0;
  if (body.hourly_rate !== undefined && body.hourly_rate !== null && body.hourly_rate !== '') {
    const parsedRate = Number(body.hourly_rate);
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      throw new ApiError(400, 'Hourly rate must be a non-negative number');
    }
    hourlyRate = parsedRate;
  }

  return { name, email, password, role, bio, hourlyRate };
}

function validateLoginInput(body = {}) {
  const email = validateEmail(body.email);
  if (typeof body.password !== 'string' || body.password.length === 0) {
    throw new ApiError(400, 'Password is required');
  }
  return { email, password: body.password };
}

module.exports = {
  PUBLIC_ROLES,
  ALL_ROLES,
  requireNonEmptyString,
  validateEmail,
  validatePassword,
  validatePositiveNumber,
  validatePositiveInteger,
  validateRegisterInput,
  validateLoginInput,
};
