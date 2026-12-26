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

const GIG_STATUSES = ['open', 'in_progress', 'completed', 'cancelled'];
const GIG_SORT_MAP = {
  newest: 'g.created_at DESC, g.id DESC',
  oldest: 'g.created_at ASC, g.id ASC',
  budget_asc: 'g.budget ASC, g.id DESC',
  budget_desc: 'g.budget DESC, g.id DESC',
  deadline_asc: 'CASE WHEN g.deadline IS NULL THEN 1 ELSE 0 END, g.deadline ASC, g.id DESC',
};
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function validateDateString(value, fieldName) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value !== 'string' || !DATE_REGEX.test(value.trim())) {
    throw new ApiError(400, `${fieldName} must be in YYYY-MM-DD format`);
  }
  const normalized = value.trim();
  const [year, month, day] = normalized.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw new ApiError(400, `${fieldName} is not a valid calendar date`);
  }
  return normalized;
}

function validateSkillName(name) {
  return requireNonEmptyString(name, 'Skill name', { min: 1, max: 60 });
}

function validateSkillIds(rawIds, fieldName = 'skill_ids') {
  if (rawIds === undefined || rawIds === null) {
    return undefined;
  }
  if (!Array.isArray(rawIds)) {
    throw new ApiError(400, `${fieldName} must be an array of positive integers`);
  }
  if (rawIds.length > 25) {
    throw new ApiError(400, `${fieldName} cannot contain more than 25 skills`);
  }
  const unique = new Set();
  for (const rawId of rawIds) {
    const id = validatePositiveInteger(rawId, `${fieldName} item`);
    unique.add(id);
  }
  return Array.from(unique);
}

function validateCreateGigInput(body = {}) {
  const title = requireNonEmptyString(body.title, 'Title', { min: 3, max: 150 });
  const description = requireNonEmptyString(body.description, 'Description', {
    min: 10,
    max: 5000,
  });
  const budget = validatePositiveNumber(body.budget, 'Budget');
  const deadline = validateDateString(body.deadline, 'Deadline');
  const rawSkills = body.skill_ids !== undefined ? body.skill_ids : body.skillIds;
  const skillIds = rawSkills !== undefined ? validateSkillIds(rawSkills) : [];

  return { title, description, budget, deadline, skillIds };
}

function validateUpdateGigInput(body = {}) {
  const updates = {};

  if (body.status !== undefined) {
    throw new ApiError(
      400,
      'Gig status cannot be updated directly here. Use the cancel endpoint or bid/contract workflow'
    );
  }

  if (body.title !== undefined) {
    updates.title = requireNonEmptyString(body.title, 'Title', { min: 3, max: 150 });
  }
  if (body.description !== undefined) {
    updates.description = requireNonEmptyString(body.description, 'Description', {
      min: 10,
      max: 5000,
    });
  }
  if (body.budget !== undefined) {
    updates.budget = validatePositiveNumber(body.budget, 'Budget');
  }
  if (body.deadline !== undefined) {
    updates.deadline = validateDateString(body.deadline, 'Deadline');
  }

  const rawSkills = body.skill_ids !== undefined ? body.skill_ids : body.skillIds;
  if (rawSkills !== undefined) {
    updates.skillIds = validateSkillIds(rawSkills);
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'Provide at least one field to update');
  }

  return updates;
}

function validateGigListQuery(query = {}) {
  const page =
    query.page !== undefined ? validatePositiveInteger(query.page, 'page') : 1;
  const limit =
    query.limit !== undefined ? validatePositiveInteger(query.limit, 'limit') : 10;

  if (limit > 50) {
    throw new ApiError(400, 'limit cannot exceed 50');
  }

  const search =
    typeof query.search === 'string' && query.search.trim() !== ''
      ? query.search.trim()
      : null;

  let status = null;
  if (query.status !== undefined && query.status !== '') {
    const normalizedStatus = String(query.status).trim().toLowerCase();
    if (!GIG_STATUSES.includes(normalizedStatus)) {
      throw new ApiError(
        400,
        `status must be one of: ${GIG_STATUSES.join(', ')}`
      );
    }
    status = normalizedStatus;
  }

  const minBudget =
    query.minBudget !== undefined && query.minBudget !== ''
      ? validatePositiveNumber(query.minBudget, 'minBudget')
      : null;
  const maxBudget =
    query.maxBudget !== undefined && query.maxBudget !== ''
      ? validatePositiveNumber(query.maxBudget, 'maxBudget')
      : null;

  if (minBudget !== null && maxBudget !== null && minBudget > maxBudget) {
    throw new ApiError(400, 'minBudget cannot be greater than maxBudget');
  }

  const skillId =
    query.skillId !== undefined && query.skillId !== ''
      ? validatePositiveInteger(query.skillId, 'skillId')
      : null;

  const skill =
    typeof query.skill === 'string' && query.skill.trim() !== ''
      ? query.skill.trim()
      : null;

  const clientId =
    query.clientId !== undefined && query.clientId !== ''
      ? validatePositiveInteger(query.clientId, 'clientId')
      : null;

  const sortKey =
    typeof query.sort === 'string' && query.sort.trim() !== ''
      ? query.sort.trim().toLowerCase()
      : 'newest';

  if (!Object.prototype.hasOwnProperty.call(GIG_SORT_MAP, sortKey)) {
    throw new ApiError(
      400,
      `sort must be one of: ${Object.keys(GIG_SORT_MAP).join(', ')}`
    );
  }

  return {
    page,
    limit,
    offset: (page - 1) * limit,
    search,
    status,
    minBudget,
    maxBudget,
    skillId,
    skill,
    clientId,
    sortKey,
    orderBy: GIG_SORT_MAP[sortKey],
  };
}

const BID_STATUSES = ['pending', 'accepted', 'rejected', 'withdrawn'];

function validateCreateBidInput(body = {}) {
  const amount = validatePositiveNumber(body.amount, 'Amount');
  const deliveryDays = validatePositiveInteger(
    body.delivery_days !== undefined ? body.delivery_days : body.deliveryDays,
    'Delivery days'
  );
  const proposal = requireNonEmptyString(body.proposal, 'Proposal', {
    min: 10,
    max: 3000,
  });

  return { amount, deliveryDays, proposal };
}

function validateUpdateBidInput(body = {}) {
  if (body.status !== undefined) {
    throw new ApiError(
      400,
      'Bid status cannot be updated directly here. Use withdraw, accept, or reject endpoints'
    );
  }

  const updates = {};
  if (body.amount !== undefined) {
    updates.amount = validatePositiveNumber(body.amount, 'Amount');
  }
  const rawDays =
    body.delivery_days !== undefined ? body.delivery_days : body.deliveryDays;
  if (rawDays !== undefined) {
    updates.delivery_days = validatePositiveInteger(rawDays, 'Delivery days');
  }
  if (body.proposal !== undefined) {
    updates.proposal = requireNonEmptyString(body.proposal, 'Proposal', {
      min: 10,
      max: 3000,
    });
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'Provide at least one field to update');
  }

  return updates;
}

function validateBidStatusFilter(rawStatus) {
  if (rawStatus === undefined || rawStatus === '') {
    return null;
  }
  const normalized = String(rawStatus).trim().toLowerCase();
  if (!BID_STATUSES.includes(normalized)) {
    throw new ApiError(400, `status must be one of: ${BID_STATUSES.join(', ')}`);
  }
  return normalized;
}

const CONTRACT_STATUSES = ['active', 'completed', 'cancelled'];
const MILESTONE_STATUSES = ['pending', 'submitted', 'approved', 'rejected'];

function validateContractStatusFilter(rawStatus) {
  if (rawStatus === undefined || rawStatus === '') {
    return null;
  }
  const normalized = String(rawStatus).trim().toLowerCase();
  if (!CONTRACT_STATUSES.includes(normalized)) {
    throw new ApiError(
      400,
      `status must be one of: ${CONTRACT_STATUSES.join(', ')}`
    );
  }
  return normalized;
}

function validateMilestoneStatusFilter(rawStatus) {
  if (rawStatus === undefined || rawStatus === '') {
    return null;
  }
  const normalized = String(rawStatus).trim().toLowerCase();
  if (!MILESTONE_STATUSES.includes(normalized)) {
    throw new ApiError(
      400,
      `status must be one of: ${MILESTONE_STATUSES.join(', ')}`
    );
  }
  return normalized;
}

function validateCreateContractInput(body = {}) {
  const bidId = validatePositiveInteger(
    body.bid_id !== undefined ? body.bid_id : body.bidId,
    'bid_id'
  );
  const rawAgreed =
    body.agreed_amount !== undefined ? body.agreed_amount : body.agreedAmount;
  const agreedAmount =
    rawAgreed !== undefined && rawAgreed !== null && rawAgreed !== ''
      ? validatePositiveNumber(rawAgreed, 'agreed_amount')
      : null;

  return { bidId, agreedAmount };
}

function validateUpdateContractInput(body = {}) {
  if (body.status !== undefined) {
    throw new ApiError(
      400,
      'Contract status cannot be updated here. Use PATCH /contracts/:id/status'
    );
  }
  const rawAgreed =
    body.agreed_amount !== undefined ? body.agreed_amount : body.agreedAmount;
  if (rawAgreed === undefined) {
    throw new ApiError(400, 'Provide agreed_amount to update');
  }
  return {
    agreed_amount: validatePositiveNumber(rawAgreed, 'agreed_amount'),
  };
}

function validateContractStatusInput(body = {}) {
  if (typeof body.status !== 'string') {
    throw new ApiError(400, 'status is required (completed or cancelled)');
  }
  const status = body.status.trim().toLowerCase();
  if (!['completed', 'cancelled'].includes(status)) {
    throw new ApiError(400, 'status must be either "completed" or "cancelled"');
  }
  return status;
}

function validateCreateMilestoneInput(body = {}) {
  const title = requireNonEmptyString(body.title, 'Title', { min: 3, max: 150 });
  const amount = validatePositiveNumber(body.amount, 'Amount');

  let description = '';
  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== 'string') {
      throw new ApiError(400, 'Description must be a string');
    }
    description = body.description.trim();
    if (description.length > 3000) {
      throw new ApiError(400, 'Description must be at most 3000 characters long');
    }
  }

  const dueDate = validateDateString(
    body.due_date !== undefined ? body.due_date : body.dueDate,
    'Due date'
  );

  return { title, description, amount, dueDate };
}

function validateUpdateMilestoneInput(body = {}) {
  if (body.status !== undefined) {
    throw new ApiError(
      400,
      'Milestone status cannot be updated here. Use submit, approve, or reject endpoints'
    );
  }

  const updates = {};
  if (body.title !== undefined) {
    updates.title = requireNonEmptyString(body.title, 'Title', { min: 3, max: 150 });
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      throw new ApiError(400, 'Description must be a string');
    }
    const trimmed = body.description.trim();
    if (trimmed.length > 3000) {
      throw new ApiError(400, 'Description must be at most 3000 characters long');
    }
    updates.description = trimmed;
  }
  if (body.amount !== undefined) {
    updates.amount = validatePositiveNumber(body.amount, 'Amount');
  }
  const rawDueDate = body.due_date !== undefined ? body.due_date : body.dueDate;
  if (rawDueDate !== undefined) {
    updates.due_date = validateDateString(rawDueDate, 'Due date');
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'Provide at least one field to update');
  }

  return updates;
}

function validateSubmitMilestoneInput(body = {}) {
  const rawDeliverable =
    body.deliverable_path !== undefined
      ? body.deliverable_path
      : body.deliverable_url !== undefined
        ? body.deliverable_url
        : body.deliverable !== undefined
          ? body.deliverable
          : undefined;

  const deliverablePath = requireNonEmptyString(
    rawDeliverable,
    'Deliverable reference',
    { min: 3, max: 500 }
  );

  return { deliverablePath };
}

const REVIEW_SORT_MAP = {
  newest: 'r.created_at DESC, r.id DESC',
  oldest: 'r.created_at ASC, r.id ASC',
  highest: 'r.rating DESC, r.created_at DESC, r.id DESC',
  lowest: 'r.rating ASC, r.created_at DESC, r.id DESC',
};

function validateRating(value, fieldName = 'Rating') {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    throw new ApiError(400, `${fieldName} must be an integer between 1 and 5`);
  }
  return num;
}

function validateReviewComment(rawComment) {
  if (rawComment === undefined || rawComment === null) {
    return '';
  }
  if (typeof rawComment !== 'string') {
    throw new ApiError(400, 'Comment must be a string');
  }
  const trimmed = rawComment.trim();
  if (trimmed.length > 2000) {
    throw new ApiError(400, 'Comment must be at most 2000 characters long');
  }
  return trimmed;
}

function validateCreateReviewInput(body = {}) {
  const rating = validateRating(body.rating, 'Rating');
  const comment = validateReviewComment(body.comment);
  return { rating, comment };
}

function validateUpdateReviewInput(body = {}) {
  const updates = {};
  if (body.rating !== undefined) {
    updates.rating = validateRating(body.rating, 'Rating');
  }
  if (body.comment !== undefined) {
    updates.comment = validateReviewComment(body.comment);
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'Provide rating and/or comment to update');
  }
  return updates;
}

function validateReviewListQuery(query = {}) {
  const page =
    query.page !== undefined ? validatePositiveInteger(query.page, 'page') : 1;
  const limit =
    query.limit !== undefined ? validatePositiveInteger(query.limit, 'limit') : 10;

  if (limit > 50) {
    throw new ApiError(400, 'limit cannot exceed 50');
  }

  const rating =
    query.rating !== undefined && query.rating !== ''
      ? validateRating(query.rating, 'rating')
      : null;
  const minRating =
    query.minRating !== undefined && query.minRating !== ''
      ? validateRating(query.minRating, 'minRating')
      : null;
  const maxRating =
    query.maxRating !== undefined && query.maxRating !== ''
      ? validateRating(query.maxRating, 'maxRating')
      : null;

  if (minRating !== null && maxRating !== null && minRating > maxRating) {
    throw new ApiError(400, 'minRating cannot be greater than maxRating');
  }

  const revieweeId =
    query.revieweeId !== undefined && query.revieweeId !== ''
      ? validatePositiveInteger(query.revieweeId, 'revieweeId')
      : null;
  const reviewerId =
    query.reviewerId !== undefined && query.reviewerId !== ''
      ? validatePositiveInteger(query.reviewerId, 'reviewerId')
      : null;
  const contractId =
    query.contractId !== undefined && query.contractId !== ''
      ? validatePositiveInteger(query.contractId, 'contractId')
      : null;

  const sortKey =
    typeof query.sort === 'string' && query.sort.trim() !== ''
      ? query.sort.trim().toLowerCase()
      : 'newest';

  if (!Object.prototype.hasOwnProperty.call(REVIEW_SORT_MAP, sortKey)) {
    throw new ApiError(
      400,
      `sort must be one of: ${Object.keys(REVIEW_SORT_MAP).join(', ')}`
    );
  }

  return {
    page,
    limit,
    offset: (page - 1) * limit,
    rating,
    minRating,
    maxRating,
    revieweeId,
    reviewerId,
    contractId,
    sortKey,
    orderBy: REVIEW_SORT_MAP[sortKey],
  };
}

function validateYearQuery(rawYear) {
  const now = new Date();
  if (rawYear === undefined || rawYear === '') {
    return now.getUTCFullYear();
  }
  const year = Number(rawYear);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new ApiError(400, 'year must be an integer between 2000 and 2100');
  }
  return year;
}

function validateYearMonthQuery(query = {}) {
  const now = new Date();
  const year = validateYearQuery(query.year);

  let month;
  if (query.month === undefined || query.month === '') {
    month = now.getUTCMonth() + 1;
  } else {
    month = Number(query.month);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new ApiError(400, 'month must be an integer between 1 and 12');
    }
  }

  const format =
    query.format === undefined || query.format === ''
      ? 'json'
      : String(query.format).trim().toLowerCase();

  if (!['json', 'csv'].includes(format)) {
    throw new ApiError(400, 'format must be either "json" or "csv"');
  }

  const period = `${year}-${String(month).padStart(2, '0')}`;
  return { year, month, period, format };
}

module.exports = {
  PUBLIC_ROLES,
  ALL_ROLES,
  GIG_STATUSES,
  BID_STATUSES,
  CONTRACT_STATUSES,
  MILESTONE_STATUSES,
  requireNonEmptyString,
  validateEmail,
  validatePassword,
  validatePositiveNumber,
  validatePositiveInteger,
  validateRegisterInput,
  validateLoginInput,
  validateDateString,
  validateSkillName,
  validateSkillIds,
  validateCreateGigInput,
  validateUpdateGigInput,
  validateGigListQuery,
  validateCreateBidInput,
  validateUpdateBidInput,
  validateBidStatusFilter,
  validateContractStatusFilter,
  validateMilestoneStatusFilter,
  validateCreateContractInput,
  validateUpdateContractInput,
  validateContractStatusInput,
  validateCreateMilestoneInput,
  validateUpdateMilestoneInput,
  validateSubmitMilestoneInput,
  validateRating,
  validateCreateReviewInput,
  validateUpdateReviewInput,
  validateReviewListQuery,
  validateYearQuery,
  validateYearMonthQuery,
};
