const Bid = require('../models/Bid.model');
const Gig = require('../models/Gig.model');
const Contract = require('../models/Contract.model');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { runWithTransaction } = require('../config/db');
const {
  ensureObjectId,
  requireNonEmptyString,
  validatePositiveNumber,
  validatePositiveInteger,
  validateEnumValue,
} = require('../utils/validation.util');
const { parsePagination, parseSort, buildPaginationMeta } = require('../utils/query.util');

const BID_STATUSES = ['pending', 'accepted', 'rejected', 'withdrawn'];
const BID_SORT_MAP = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  amount_asc: { amount: 1 },
  amount_desc: { amount: -1 },
};

function populateBid(query) {
  return query
    .populate({
      path: 'gig',
      select: 'title budget deadline status client',
      populate: { path: 'client', select: 'name role' },
    })
    .populate('freelancer', 'name role bio hourlyRate skills');
}

const createBid = asyncHandler(async (req, res) => {
  const gigId = ensureObjectId(req.params.gigId, 'Gig ID');
  const amount = validatePositiveNumber(req.body.amount, 'Amount');
  const deliveryDays = validatePositiveInteger(
    req.body.deliveryDays !== undefined ? req.body.deliveryDays : req.body.delivery_days,
    'deliveryDays'
  );
  const proposal = requireNonEmptyString(req.body.proposal, 'Proposal', {
    min: 10,
    max: 3000,
  });

  const gig = await Gig.findById(gigId).select('client status');
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }
  if (gig.status !== 'open') {
    throw new ApiError(409, `Cannot bid on a gig with status "${gig.status}"`);
  }
  if (await Contract.exists({ gig: gigId })) {
    throw new ApiError(409, 'Cannot bid on a gig that already has a contract');
  }
  if (gig.client.toString() === req.user._id.toString()) {
    throw new ApiError(403, 'You cannot bid on your own gig');
  }

  const created = await Bid.create({
    gig: gigId,
    freelancer: req.user._id,
    amount,
    deliveryDays,
    proposal,
    status: 'pending',
  });

  const bid = await populateBid(Bid.findById(created._id));

  res.status(201).json({
    success: true,
    message: 'Bid submitted successfully',
    data: { bid },
  });
});

const listBidsForGig = asyncHandler(async (req, res) => {
  const gigId = ensureObjectId(req.params.gigId, 'Gig ID');
  const { page, limit, skip } = parsePagination(req.query);
  const { sortSpec } = parseSort(req.query.sort, BID_SORT_MAP, 'newest');

  const gig = await Gig.findById(gigId).select('client');
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }
  if (req.user.role !== 'admin' && gig.client.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Access denied. You can only view bids on your own gigs');
  }

  const filter = { gig: gigId };
  if (req.query.status) {
    filter.status = validateEnumValue(req.query.status, BID_STATUSES, 'status');
  }

  const [total, bids] = await Promise.all([
    Bid.countDocuments(filter),
    populateBid(Bid.find(filter).sort(sortSpec).skip(skip).limit(limit)),
  ]);

  res.status(200).json({
    success: true,
    data: {
      bids,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const listMyBids = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { sortSpec } = parseSort(req.query.sort, BID_SORT_MAP, 'newest');

  const filter = { freelancer: req.user._id };
  if (req.query.status) {
    filter.status = validateEnumValue(req.query.status, BID_STATUSES, 'status');
  }

  const [total, bids] = await Promise.all([
    Bid.countDocuments(filter),
    populateBid(Bid.find(filter).sort(sortSpec).skip(skip).limit(limit)),
  ]);

  res.status(200).json({
    success: true,
    data: {
      bids,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const listAllBids = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { sortSpec } = parseSort(req.query.sort, BID_SORT_MAP, 'newest');

  const filter = {};
  if (req.query.status) {
    filter.status = validateEnumValue(req.query.status, BID_STATUSES, 'status');
  }
  if (req.query.gigId) {
    filter.gig = ensureObjectId(String(req.query.gigId), 'gigId');
  }

  const [total, bids] = await Promise.all([
    Bid.countDocuments(filter),
    populateBid(Bid.find(filter).sort(sortSpec).skip(skip).limit(limit)),
  ]);

  res.status(200).json({
    success: true,
    data: {
      bids,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const getBidById = asyncHandler(async (req, res) => {
  const bidId = ensureObjectId(req.params.id, 'Bid ID');
  const bid = await populateBid(Bid.findById(bidId));
  if (!bid) {
    throw new ApiError(404, 'Bid not found');
  }

  const isAdmin = req.user.role === 'admin';
  const isFreelancer = bid.freelancer._id.toString() === req.user._id.toString();
  const isGigOwner = bid.gig.client._id.toString() === req.user._id.toString();

  if (!isAdmin && !isFreelancer && !isGigOwner) {
    throw new ApiError(403, 'Access denied. You are not authorized to view this bid');
  }

  res.status(200).json({
    success: true,
    data: { bid },
  });
});

const updateBid = asyncHandler(async (req, res) => {
  const bidId = ensureObjectId(req.params.id, 'Bid ID');
  if (req.body.status !== undefined) {
    throw new ApiError(400, 'Bid status cannot be updated directly here');
  }

  const bid = await Bid.findById(bidId);
  if (!bid) {
    throw new ApiError(404, 'Bid not found');
  }
  if (bid.freelancer.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Access denied. You can only update your own bids');
  }
  if (bid.status !== 'pending') {
    throw new ApiError(409, `Only pending bids can be updated (status: ${bid.status})`);
  }

  const gig = await Gig.findById(bid.gig).select('status');
  if (!gig || gig.status !== 'open') {
    throw new ApiError(409, 'Cannot update bid because gig is no longer open');
  }

  let changed = false;
  if (req.body.amount !== undefined) {
    bid.amount = validatePositiveNumber(req.body.amount, 'Amount');
    changed = true;
  }
  if (req.body.deliveryDays !== undefined || req.body.delivery_days !== undefined) {
    bid.deliveryDays = validatePositiveInteger(
      req.body.deliveryDays ?? req.body.delivery_days,
      'deliveryDays'
    );
    changed = true;
  }
  if (req.body.proposal !== undefined) {
    bid.proposal = requireNonEmptyString(req.body.proposal, 'Proposal', {
      min: 10,
      max: 3000,
    });
    changed = true;
  }
  if (!changed) {
    throw new ApiError(400, 'Provide at least one field to update');
  }

  await bid.save();
  const populated = await populateBid(Bid.findById(bidId));

  res.status(200).json({
    success: true,
    message: 'Bid updated successfully',
    data: { bid: populated },
  });
});

const withdrawBid = asyncHandler(async (req, res) => {
  const bidId = ensureObjectId(req.params.id, 'Bid ID');
  const bid = await Bid.findById(bidId);
  if (!bid) {
    throw new ApiError(404, 'Bid not found');
  }
  if (bid.freelancer.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Access denied. You can only withdraw your own bids');
  }
  if (bid.status !== 'pending') {
    throw new ApiError(409, `Only pending bids can be withdrawn (status: ${bid.status})`);
  }

  bid.status = 'withdrawn';
  await bid.save();
  const populated = await populateBid(Bid.findById(bidId));

  res.status(200).json({
    success: true,
    message: 'Bid withdrawn successfully',
    data: { bid: populated },
  });
});

const deleteBid = asyncHandler(async (req, res) => {
  const bidId = ensureObjectId(req.params.id, 'Bid ID');
  const bid = await Bid.findById(bidId);
  if (!bid) {
    throw new ApiError(404, 'Bid not found');
  }
  if (req.user.role !== 'admin' && bid.freelancer.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Access denied. You can only delete your own bids');
  }

  if (bid.status === 'accepted' || (await Contract.exists({ bid: bidId }))) {
    throw new ApiError(409, 'Cannot delete an accepted bid linked to a contract');
  }

  await bid.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Bid deleted successfully',
  });
});

const acceptBid = asyncHandler(async (req, res) => {
  const bidId = ensureObjectId(req.params.id, 'Bid ID');

  const outcome = await runWithTransaction(async (session) => {
    const opts = session ? { session } : {};
    const bidDoc = await Bid.findById(bidId, null, opts);
    if (!bidDoc) {
      throw new ApiError(404, 'Bid not found');
    }

    const gigDoc = await Gig.findById(bidDoc.gig, null, opts);
    if (!gigDoc) {
      throw new ApiError(404, 'Associated gig not found');
    }

    if (gigDoc.client.toString() !== req.user._id.toString()) {
      throw new ApiError(403, 'Access denied. Only the gig owner can accept a bid');
    }

    if (bidDoc.status !== 'pending') {
      throw new ApiError(409, `Only pending bids can be accepted (status: ${bidDoc.status})`);
    }
    if (gigDoc.status !== 'open') {
      throw new ApiError(409, `Gig is not open for accepting bids (status: ${gigDoc.status})`);
    }

    // Atomic conditional lock on the gig (prevents race conditions even on standalone MongoDB).
    const lockedGig = await Gig.findOneAndUpdate(
      { _id: gigDoc._id, status: 'open' },
      { $set: { status: 'in_progress' } },
      { returnDocument: 'after', ...opts }
    );
    if (!lockedGig) {
      throw new ApiError(409, 'Gig is no longer open for bid acceptance');
    }

    // Atomic conditional lock on the bid.
    const lockedBid = await Bid.findOneAndUpdate(
      { _id: bidDoc._id, status: 'pending' },
      { $set: { status: 'accepted' } },
      { returnDocument: 'after', ...opts }
    );
    if (!lockedBid) {
      if (!session) {
        await Gig.updateOne({ _id: gigDoc._id }, { $set: { status: 'open' } });
      }
      throw new ApiError(409, 'Bid is no longer pending');
    }

    let createdContract;
    try {
      const [contractDoc] = await Contract.create(
        [
          {
            gig: gigDoc._id,
            bid: bidDoc._id,
            client: gigDoc.client,
            freelancer: bidDoc.freelancer,
            agreedAmount: bidDoc.amount,
            status: 'active',
          },
        ],
        opts
      );
      createdContract = contractDoc;
    } catch (err) {
      if (!session) {
        await Bid.updateOne({ _id: bidDoc._id }, { $set: { status: 'pending' } });
        await Gig.updateOne({ _id: gigDoc._id }, { $set: { status: 'open' } });
      }
      throw err;
    }

    const rejectResult = await Bid.updateMany(
      { gig: gigDoc._id, _id: { $ne: bidDoc._id }, status: 'pending' },
      { $set: { status: 'rejected' } },
      opts
    );

    return {
      bidId: bidDoc._id,
      contractId: createdContract._id,
      rejectedCompetingBids: rejectResult.modifiedCount,
    };
  });

  const [bid, contract] = await Promise.all([
    populateBid(Bid.findById(outcome.bidId)),
    Contract.findById(outcome.contractId)
      .populate('gig', 'title budget status')
      .populate('client', 'name role')
      .populate('freelancer', 'name role hourlyRate'),
  ]);

  res.status(200).json({
    success: true,
    message: 'Bid accepted and contract created successfully',
    data: {
      bid,
      contract,
      rejectedCompetingBids: outcome.rejectedCompetingBids,
    },
  });
});

const rejectBid = asyncHandler(async (req, res) => {
  const bidId = ensureObjectId(req.params.id, 'Bid ID');

  const bidDoc = await Bid.findById(bidId);
  if (!bidDoc) {
    throw new ApiError(404, 'Bid not found');
  }
  const gig = await Gig.findById(bidDoc.gig).select('client');
  if (!gig || gig.client.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Access denied. Only the gig owner can reject a bid');
  }
  if (bidDoc.status !== 'pending') {
    throw new ApiError(409, `Only pending bids can be rejected (status: ${bidDoc.status})`);
  }

  bidDoc.status = 'rejected';
  await bidDoc.save();
  const bid = await populateBid(Bid.findById(bidId));

  res.status(200).json({
    success: true,
    message: 'Bid rejected successfully',
    data: { bid },
  });
});

module.exports = {
  createBid,
  listBidsForGig,
  listMyBids,
  listAllBids,
  getBidById,
  updateBid,
  withdrawBid,
  deleteBid,
  acceptBid,
  rejectBid,
};
