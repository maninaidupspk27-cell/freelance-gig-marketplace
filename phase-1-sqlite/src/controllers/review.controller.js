const { getDb, runInTransaction } = require('../config/database');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { assertContractPartyOrAdmin } = require('./contract.controller');
const {
  validatePositiveInteger,
  validateCreateReviewInput,
  validateUpdateReviewInput,
  validateReviewListQuery,
} = require('../utils/validation.util');

const REVIEW_DETAIL_SELECT = `
  SELECT
    r.id,
    r.contract_id,
    ct.gig_id,
    g.title AS gig_title,
    r.reviewer_id,
    rv.name AS reviewer_name,
    rv.role AS reviewer_role,
    r.reviewee_id,
    re.name AS reviewee_name,
    re.role AS reviewee_role,
    r.rating,
    r.comment,
    r.created_at,
    r.updated_at
  FROM reviews r
  INNER JOIN contracts ct ON ct.id = r.contract_id
  INNER JOIN gigs g ON g.id = ct.gig_id
  INNER JOIN users rv ON rv.id = r.reviewer_id
  INNER JOIN users re ON re.id = r.reviewee_id
`;

async function fetchReviewById(db, reviewId) {
  return db.get(`${REVIEW_DETAIL_SELECT} WHERE r.id = ?`, [reviewId]);
}

async function getRatingSummary(db, userId) {
  const summary = await db.get(
    `SELECT
       COUNT(*) AS total_reviews,
       COALESCE(ROUND(AVG(rating), 2), 0) AS avg_rating,
       COALESCE(SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END), 0) AS stars_5,
       COALESCE(SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END), 0) AS stars_4,
       COALESCE(SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END), 0) AS stars_3,
       COALESCE(SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END), 0) AS stars_2,
       COALESCE(SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END), 0) AS stars_1
     FROM reviews
     WHERE reviewee_id = ?`,
    [userId]
  );

  return {
    user_id: Number(userId),
    avg_rating: summary.avg_rating,
    total_reviews: summary.total_reviews,
    rating_breakdown: {
      1: summary.stars_1,
      2: summary.stars_2,
      3: summary.stars_3,
      4: summary.stars_4,
      5: summary.stars_5,
    },
  };
}

function buildReviewFilterClauses(filters, forcedRevieweeId = null) {
  const conditions = [];
  const params = [];

  const revieweeId = forcedRevieweeId !== null ? forcedRevieweeId : filters.revieweeId;
  if (revieweeId !== null) {
    conditions.push('r.reviewee_id = ?');
    params.push(revieweeId);
  }
  if (filters.reviewerId !== null) {
    conditions.push('r.reviewer_id = ?');
    params.push(filters.reviewerId);
  }
  if (filters.contractId !== null) {
    conditions.push('r.contract_id = ?');
    params.push(filters.contractId);
  }
  if (filters.rating !== null) {
    conditions.push('r.rating = ?');
    params.push(filters.rating);
  }
  if (filters.minRating !== null) {
    conditions.push('r.rating >= ?');
    params.push(filters.minRating);
  }
  if (filters.maxRating !== null) {
    conditions.push('r.rating <= ?');
    params.push(filters.maxRating);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

const createReviewForContract = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.contractId, 'Contract ID');
  const { rating, comment } = validateCreateReviewInput(req.body);

  const result = await runInTransaction(async (db) => {
    const contract = await db.get('SELECT * FROM contracts WHERE id = ?', [contractId]);
    if (!contract) {
      throw new ApiError(404, 'Contract not found');
    }

    const isClient = Number(contract.client_id) === Number(req.user.id);
    const isFreelancer = Number(contract.freelancer_id) === Number(req.user.id);

    if (!isClient && !isFreelancer) {
      throw new ApiError(
        403,
        'Access denied. Only participants of this contract can submit a review'
      );
    }

    if (contract.status !== 'completed') {
      throw new ApiError(
        409,
        `Reviews can only be submitted after contract completion (current status: ${contract.status})`
      );
    }

    const approvedWork = await db.get(
      `SELECT COUNT(*) AS count
       FROM milestones
       WHERE contract_id = ? AND status = 'approved'`,
      [contractId]
    );
    if (!approvedWork || approvedWork.count === 0) {
      throw new ApiError(
        409,
        'Reviews require at least one approved milestone confirming completed work'
      );
    }

    const existing = await db.get(
      'SELECT id FROM reviews WHERE contract_id = ? AND reviewer_id = ?',
      [contractId, req.user.id]
    );
    if (existing) {
      throw new ApiError(
        409,
        'You have already submitted a review for this contract'
      );
    }

    // Automatically target the opposite party so users cannot spoof reviewee_id.
    const revieweeId = isClient ? contract.freelancer_id : contract.client_id;

    const insert = await db.run(
      `INSERT INTO reviews (contract_id, reviewer_id, reviewee_id, rating, comment)
       VALUES (?, ?, ?, ?, ?)`,
      [contractId, req.user.id, revieweeId, rating, comment]
    );

    const review = await fetchReviewById(db, insert.lastID);
    const ratingSummary = await getRatingSummary(db, revieweeId);

    return { review, rating_summary: ratingSummary };
  });

  res.status(201).json({
    success: true,
    message: 'Review submitted successfully',
    data: result,
  });
});

const listReviewsForContract = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.contractId, 'Contract ID');
  const db = getDb();

  const contract = await db.get('SELECT * FROM contracts WHERE id = ?', [contractId]);
  if (!contract) {
    throw new ApiError(404, 'Contract not found');
  }

  assertContractPartyOrAdmin(contract, req.user);

  const reviews = await db.all(
    `${REVIEW_DETAIL_SELECT}
     WHERE r.contract_id = ?
     ORDER BY r.created_at DESC, r.id DESC`,
    [contractId]
  );

  res.status(200).json({
    success: true,
    data: { reviews },
  });
});

const listReviewsForUser = asyncHandler(async (req, res) => {
  const userId = validatePositiveInteger(req.params.userId, 'User ID');
  const filters = validateReviewListQuery(req.query);
  const db = getDb();

  const user = await db.get(
    'SELECT id, name, role, bio, hourly_rate FROM users WHERE id = ?',
    [userId]
  );
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const { whereClause, params } = buildReviewFilterClauses(filters, userId);

  const countRow = await db.get(
    `SELECT COUNT(*) AS total FROM reviews r ${whereClause}`,
    params
  );
  const total = countRow.total;
  const totalPages = total === 0 ? 0 : Math.ceil(total / filters.limit);

  // filters.orderBy comes strictly from REVIEW_SORT_MAP allowlist.
  const reviews = await db.all(
    `${REVIEW_DETAIL_SELECT}
     ${whereClause}
     ORDER BY ${filters.orderBy}
     LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );

  const ratingSummary = await getRatingSummary(db, userId);

  res.status(200).json({
    success: true,
    data: {
      user,
      rating_summary: ratingSummary,
      reviews,
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages,
        hasNextPage: filters.page < totalPages,
        hasPrevPage: filters.page > 1 && totalPages > 0,
      },
    },
  });
});

const listReviews = asyncHandler(async (req, res) => {
  const filters = validateReviewListQuery(req.query);
  const db = getDb();

  const { whereClause, params } = buildReviewFilterClauses(filters);

  const countRow = await db.get(
    `SELECT COUNT(*) AS total FROM reviews r ${whereClause}`,
    params
  );
  const total = countRow.total;
  const totalPages = total === 0 ? 0 : Math.ceil(total / filters.limit);

  const reviews = await db.all(
    `${REVIEW_DETAIL_SELECT}
     ${whereClause}
     ORDER BY ${filters.orderBy}
     LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );

  res.status(200).json({
    success: true,
    data: {
      reviews,
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages,
        hasNextPage: filters.page < totalPages,
        hasPrevPage: filters.page > 1 && totalPages > 0,
      },
    },
  });
});

const getReviewById = asyncHandler(async (req, res) => {
  const reviewId = validatePositiveInteger(req.params.id, 'Review ID');
  const db = getDb();

  const review = await fetchReviewById(db, reviewId);
  if (!review) {
    throw new ApiError(404, 'Review not found');
  }

  res.status(200).json({
    success: true,
    data: { review },
  });
});

const updateReview = asyncHandler(async (req, res) => {
  const reviewId = validatePositiveInteger(req.params.id, 'Review ID');
  const updates = validateUpdateReviewInput(req.body);

  const result = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT * FROM reviews WHERE id = ?', [reviewId]);
    if (!existing) {
      throw new ApiError(404, 'Review not found');
    }

    if (
      req.user.role !== 'admin' &&
      Number(existing.reviewer_id) !== Number(req.user.id)
    ) {
      throw new ApiError(403, 'Access denied. You can only edit your own reviews');
    }

    const setClauses = [];
    const params = [];
    if (Object.prototype.hasOwnProperty.call(updates, 'rating')) {
      setClauses.push('rating = ?');
      params.push(updates.rating);
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'comment')) {
      setClauses.push('comment = ?');
      params.push(updates.comment);
    }
    setClauses.push('updated_at = CURRENT_TIMESTAMP');

    await db.run(`UPDATE reviews SET ${setClauses.join(', ')} WHERE id = ?`, [
      ...params,
      reviewId,
    ]);

    const review = await fetchReviewById(db, reviewId);
    const ratingSummary = await getRatingSummary(db, existing.reviewee_id);

    return { review, rating_summary: ratingSummary };
  });

  res.status(200).json({
    success: true,
    message: 'Review updated successfully',
    data: result,
  });
});

const deleteReview = asyncHandler(async (req, res) => {
  const reviewId = validatePositiveInteger(req.params.id, 'Review ID');

  const ratingSummary = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT * FROM reviews WHERE id = ?', [reviewId]);
    if (!existing) {
      throw new ApiError(404, 'Review not found');
    }

    if (
      req.user.role !== 'admin' &&
      Number(existing.reviewer_id) !== Number(req.user.id)
    ) {
      throw new ApiError(403, 'Access denied. You can only delete your own reviews');
    }

    await db.run('DELETE FROM reviews WHERE id = ?', [reviewId]);
    return getRatingSummary(db, existing.reviewee_id);
  });

  res.status(200).json({
    success: true,
    message: 'Review deleted successfully',
    data: { rating_summary: ratingSummary },
  });
});

module.exports = {
  createReviewForContract,
  listReviewsForContract,
  listReviewsForUser,
  listReviews,
  getReviewById,
  updateReview,
  deleteReview,
};
