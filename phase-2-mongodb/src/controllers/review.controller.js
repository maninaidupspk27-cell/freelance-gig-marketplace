const mongoose = require('mongoose');
const Review = require('../models/Review.model');
const Contract = require('../models/Contract.model');
const User = require('../models/User.model');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { assertContractPartyOrAdmin } = require('./contract.controller');
const { ensureObjectId, validateRating } = require('../utils/validation.util');
const { parsePagination, parseSort, buildPaginationMeta } = require('../utils/query.util');

const REVIEW_SORT_MAP = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  highest: { rating: -1, createdAt: -1 },
  lowest: { rating: 1, createdAt: -1 },
};

function populateReview(query) {
  return query
    .populate({
      path: 'contract',
      select: 'gig status agreedAmount',
      populate: { path: 'gig', select: 'title' },
    })
    .populate('reviewer', 'name role')
    .populate('reviewee', 'name role');
}

async function getRatingSummary(userId) {
  const objectId = new mongoose.Types.ObjectId(userId);
  const [agg] = await Review.aggregate([
    { $match: { reviewee: objectId } },
    {
      $group: {
        _id: '$reviewee',
        avgRating: { $avg: '$rating' },
        totalReviews: { $sum: 1 },
        stars5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
        stars4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
        stars3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
        stars2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
        stars1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
      },
    },
  ]);

  if (!agg) {
    return {
      userId,
      avgRating: 0,
      totalReviews: 0,
      ratingBreakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    };
  }

  return {
    userId,
    avgRating: Math.round(agg.avgRating * 100) / 100,
    totalReviews: agg.totalReviews,
    ratingBreakdown: {
      1: agg.stars1,
      2: agg.stars2,
      3: agg.stars3,
      4: agg.stars4,
      5: agg.stars5,
    },
  };
}

function buildReviewFilter(query, forcedRevieweeId = null) {
  const filter = {};
  if (forcedRevieweeId) {
    filter.reviewee = forcedRevieweeId;
  } else if (query.revieweeId) {
    filter.reviewee = ensureObjectId(String(query.revieweeId), 'revieweeId');
  }
  if (query.reviewerId) {
    filter.reviewer = ensureObjectId(String(query.reviewerId), 'reviewerId');
  }
  if (query.contractId) {
    filter.contract = ensureObjectId(String(query.contractId), 'contractId');
  }
  if (query.rating !== undefined && query.rating !== '') {
    filter.rating = validateRating(query.rating, 'rating');
  }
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
  if (minRating !== null || maxRating !== null) {
    filter.rating = {
      ...(typeof filter.rating === 'number' ? { $eq: filter.rating } : {}),
      ...(minRating !== null ? { $gte: minRating } : {}),
      ...(maxRating !== null ? { $lte: maxRating } : {}),
    };
  }
  return filter;
}

const createReviewForContract = asyncHandler(async (req, res) => {
  const contractId = ensureObjectId(req.params.contractId, 'Contract ID');
  const rating = validateRating(req.body.rating, 'Rating');
  const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
  if (comment.length > 2000) {
    throw new ApiError(400, 'Comment must be at most 2000 characters long');
  }

  const contract = await Contract.findById(contractId);
  if (!contract) throw new ApiError(404, 'Contract not found');

  const isClient = contract.client.toString() === req.user._id.toString();
  const isFreelancer = contract.freelancer.toString() === req.user._id.toString();
  if (!isClient && !isFreelancer) {
    throw new ApiError(403, 'Only participants of this contract can submit a review');
  }
  if (contract.status !== 'completed') {
    throw new ApiError(
      409,
      `Reviews can only be submitted after contract completion (status: ${contract.status})`
    );
  }

  const revieweeId = isClient ? contract.freelancer : contract.client;

  const created = await Review.create({
    contract: contractId,
    reviewer: req.user._id,
    reviewee: revieweeId,
    rating,
    comment,
  });

  const [review, ratingSummary] = await Promise.all([
    populateReview(Review.findById(created._id)),
    getRatingSummary(revieweeId.toString()),
  ]);

  res.status(201).json({
    success: true,
    message: 'Review submitted successfully',
    data: { review, ratingSummary },
  });
});

const listReviewsForContract = asyncHandler(async (req, res) => {
  const contractId = ensureObjectId(req.params.contractId, 'Contract ID');
  const contract = await Contract.findById(contractId);
  if (!contract) throw new ApiError(404, 'Contract not found');
  assertContractPartyOrAdmin(contract, req.user);

  const reviews = await populateReview(
    Review.find({ contract: contractId }).sort({ createdAt: -1 })
  );

  res.status(200).json({
    success: true,
    data: { reviews },
  });
});

const listReviewsForUser = asyncHandler(async (req, res) => {
  const userId = ensureObjectId(req.params.userId, 'User ID');
  const { page, limit, skip } = parsePagination(req.query);
  const { sortSpec } = parseSort(req.query.sort, REVIEW_SORT_MAP, 'newest');

  const user = await User.findById(userId).select('name role bio hourlyRate');
  if (!user) throw new ApiError(404, 'User not found');

  const filter = buildReviewFilter(req.query, userId);

  const [total, reviews, ratingSummary] = await Promise.all([
    Review.countDocuments(filter),
    populateReview(Review.find(filter).sort(sortSpec).skip(skip).limit(limit)),
    getRatingSummary(userId),
  ]);

  res.status(200).json({
    success: true,
    data: {
      user,
      ratingSummary,
      reviews,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const listReviews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { sortSpec } = parseSort(req.query.sort, REVIEW_SORT_MAP, 'newest');
  const filter = buildReviewFilter(req.query);

  const [total, reviews] = await Promise.all([
    Review.countDocuments(filter),
    populateReview(Review.find(filter).sort(sortSpec).skip(skip).limit(limit)),
  ]);

  res.status(200).json({
    success: true,
    data: {
      reviews,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const getReviewById = asyncHandler(async (req, res) => {
  const reviewId = ensureObjectId(req.params.id, 'Review ID');
  const review = await populateReview(Review.findById(reviewId));
  if (!review) throw new ApiError(404, 'Review not found');

  res.status(200).json({
    success: true,
    data: { review },
  });
});

const updateReview = asyncHandler(async (req, res) => {
  const reviewId = ensureObjectId(req.params.id, 'Review ID');
  const reviewDoc = await Review.findById(reviewId);
  if (!reviewDoc) throw new ApiError(404, 'Review not found');

  if (
    req.user.role !== 'admin' &&
    reviewDoc.reviewer.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Access denied. You can only edit your own reviews');
  }

  let changed = false;
  if (req.body.rating !== undefined) {
    reviewDoc.rating = validateRating(req.body.rating, 'Rating');
    changed = true;
  }
  if (req.body.comment !== undefined) {
    if (typeof req.body.comment !== 'string') {
      throw new ApiError(400, 'Comment must be a string');
    }
    const trimmed = req.body.comment.trim();
    if (trimmed.length > 2000) {
      throw new ApiError(400, 'Comment must be at most 2000 characters long');
    }
    reviewDoc.comment = trimmed;
    changed = true;
  }
  if (!changed) {
    throw new ApiError(400, 'Provide rating and/or comment to update');
  }

  await reviewDoc.save();
  const [review, ratingSummary] = await Promise.all([
    populateReview(Review.findById(reviewId)),
    getRatingSummary(reviewDoc.reviewee.toString()),
  ]);

  res.status(200).json({
    success: true,
    message: 'Review updated successfully',
    data: { review, ratingSummary },
  });
});

const deleteReview = asyncHandler(async (req, res) => {
  const reviewId = ensureObjectId(req.params.id, 'Review ID');
  const reviewDoc = await Review.findById(reviewId);
  if (!reviewDoc) throw new ApiError(404, 'Review not found');

  if (
    req.user.role !== 'admin' &&
    reviewDoc.reviewer.toString() !== req.user._id.toString()
  ) {
    throw new ApiError(403, 'Access denied. You can only delete your own reviews');
  }

  const revieweeId = reviewDoc.reviewee.toString();
  await reviewDoc.deleteOne();
  const ratingSummary = await getRatingSummary(revieweeId);

  res.status(200).json({
    success: true,
    message: 'Review deleted successfully',
    data: { ratingSummary },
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
