const ApiError = require('./apiError.util');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePagination(query = {}, { defaultLimit = 10, maxLimit = 50 } = {}) {
  let page = 1;
  if (query.page !== undefined && query.page !== '') {
    page = Number(query.page);
    if (!Number.isInteger(page) || page < 1) {
      throw new ApiError(400, 'page must be a positive integer');
    }
  }

  let limit = defaultLimit;
  if (query.limit !== undefined && query.limit !== '') {
    limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
      throw new ApiError(400, `limit must be an integer between 1 and ${maxLimit}`);
    }
  }

  return { page, limit, skip: (page - 1) * limit };
}

function parseSort(rawSort, sortMap, defaultKey = 'newest') {
  const key =
    typeof rawSort === 'string' && rawSort.trim() !== ''
      ? rawSort.trim()
      : defaultKey;

  if (!Object.prototype.hasOwnProperty.call(sortMap, key)) {
    throw new ApiError(400, `sort must be one of: ${Object.keys(sortMap).join(', ')}`);
  }

  return { sortKey: key, sortSpec: sortMap[key] };
}

function buildPaginationMeta(page, limit, total) {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1 && totalPages > 0,
  };
}

module.exports = {
  escapeRegex,
  parsePagination,
  parseSort,
  buildPaginationMeta,
};
