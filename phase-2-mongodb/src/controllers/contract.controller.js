const mongoose = require('mongoose');
const Contract = require('../models/Contract.model');
const Gig = require('../models/Gig.model');
const Bid = require('../models/Bid.model');
const Milestone = require('../models/Milestone.model');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { runWithTransaction } = require('../config/db');
const {
  ensureObjectId,
  validatePositiveNumber,
  validateEnumValue,
} = require('../utils/validation.util');
const { parsePagination, parseSort, buildPaginationMeta } = require('../utils/query.util');

const CONTRACT_SORT_MAP = {
  newest: { startedAt: -1, _id: -1 },
  oldest: { startedAt: 1, _id: 1 },
  amount_asc: { agreedAmount: 1 },
  amount_desc: { agreedAmount: -1 },
};

function assertContractPartyOrAdmin(contract, user) {
  if (user.role === 'admin') return;
  const uid = user._id.toString();
  const clientId = contract.client._id ? contract.client._id.toString() : contract.client.toString();
  const freelancerId = contract.freelancer._id
    ? contract.freelancer._id.toString()
    : contract.freelancer.toString();

  if (clientId !== uid && freelancerId !== uid) {
    throw new ApiError(403, 'Access denied. You are not a party to this contract');
  }
}

function assertContractClientOrAdmin(contract, user) {
  if (user.role === 'admin') return;
  const clientId = contract.client._id ? contract.client._id.toString() : contract.client.toString();
  if (clientId !== user._id.toString()) {
    throw new ApiError(403, 'Access denied. Only the contract client or admin can perform this action');
  }
}

async function computeContractProgress(contractId) {
  const objectId = new mongoose.Types.ObjectId(contractId);
  const [agg] = await Milestone.aggregate([
    { $match: { contract: objectId } },
    {
      $group: {
        _id: '$contract',
        totalMilestones: { $sum: 1 },
        approvedMilestones: {
          $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] },
        },
        allocatedAmount: { $sum: '$amount' },
        approvedAmount: {
          $sum: { $cond: [{ $eq: ['$status', 'approved'] }, '$amount', 0] },
        },
      },
    },
  ]);

  if (!agg) {
    return {
      totalMilestones: 0,
      approvedMilestones: 0,
      allocatedAmount: 0,
      approvedAmount: 0,
      progressPercent: 0,
    };
  }

  return {
    totalMilestones: agg.totalMilestones,
    approvedMilestones: agg.approvedMilestones,
    allocatedAmount: Math.round(agg.allocatedAmount * 100) / 100,
    approvedAmount: Math.round(agg.approvedAmount * 100) / 100,
    progressPercent: Math.round((agg.approvedMilestones / agg.totalMilestones) * 100),
  };
}

function populateContract(query) {
  return query
    .populate('gig', 'title budget status deadline')
    .populate('bid', 'amount deliveryDays status')
    .populate('client', 'name role')
    .populate('freelancer', 'name role hourlyRate');
}

const listContracts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { sortSpec } = parseSort(req.query.sort, CONTRACT_SORT_MAP, 'newest');

  const filter = {};
  if (req.user.role !== 'admin') {
    filter.$or = [{ client: req.user._id }, { freelancer: req.user._id }];
  }
  if (req.query.status) {
    filter.status = validateEnumValue(
      req.query.status,
      ['active', 'completed', 'cancelled'],
      'status'
    );
  }

  const [total, contracts] = await Promise.all([
    Contract.countDocuments(filter),
    populateContract(Contract.find(filter).sort(sortSpec).skip(skip).limit(limit)),
  ]);

  const enriched = await Promise.all(
    contracts.map(async (ct) => ({
      ...ct.toJSON(),
      progress: await computeContractProgress(ct._id),
    }))
  );

  res.status(200).json({
    success: true,
    data: {
      contracts: enriched,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const getContractById = asyncHandler(async (req, res) => {
  const contractId = ensureObjectId(req.params.id, 'Contract ID');
  const contract = await populateContract(Contract.findById(contractId));
  if (!contract) {
    throw new ApiError(404, 'Contract not found');
  }
  assertContractPartyOrAdmin(contract, req.user);

  const [progress, milestones] = await Promise.all([
    computeContractProgress(contractId),
    Milestone.find({ contract: contractId }).sort({ createdAt: 1, _id: 1 }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      contract: {
        ...contract.toJSON(),
        progress,
        milestones,
      },
    },
  });
});

// Admin-only direct contract creation (clients create contracts via PATCH /bids/:id/accept).
const createContract = asyncHandler(async (req, res) => {
  const bidId = ensureObjectId(String(req.body.bidId || req.body.bid_id || ''), 'bidId');
  const customAmount =
    req.body.agreedAmount !== undefined && req.body.agreedAmount !== ''
      ? validatePositiveNumber(req.body.agreedAmount, 'agreedAmount')
      : null;

  const contractId = await runWithTransaction(async (session) => {
    const opts = session ? { session } : {};
    const bid = await Bid.findById(bidId, null, opts);
    if (!bid) throw new ApiError(404, 'Bid not found');
    if (bid.status !== 'pending') {
      throw new ApiError(409, `Bid must be pending (status: ${bid.status})`);
    }
    const gig = await Gig.findById(bid.gig, null, opts);
    if (!gig || gig.status !== 'open') {
      throw new ApiError(409, 'Associated gig must be open');
    }

    const lockedGig = await Gig.findOneAndUpdate(
      { _id: gig._id, status: 'open' },
      { $set: { status: 'in_progress' } },
      { returnDocument: 'after', ...opts }
    );
    if (!lockedGig) throw new ApiError(409, 'Gig is no longer open');

    await Bid.updateOne({ _id: bid._id }, { $set: { status: 'accepted' } }, opts);
    await Bid.updateMany(
      { gig: gig._id, _id: { $ne: bid._id }, status: 'pending' },
      { $set: { status: 'rejected' } },
      opts
    );

    const [created] = await Contract.create(
      [
        {
          gig: gig._id,
          bid: bid._id,
          client: gig.client,
          freelancer: bid.freelancer,
          agreedAmount: customAmount !== null ? customAmount : bid.amount,
          status: 'active',
        },
      ],
      opts
    );
    return created._id;
  });

  const contract = await populateContract(Contract.findById(contractId));

  res.status(201).json({
    success: true,
    message: 'Contract created successfully',
    data: { contract },
  });
});

const updateContract = asyncHandler(async (req, res) => {
  const contractId = ensureObjectId(req.params.id, 'Contract ID');
  if (req.body.status !== undefined) {
    throw new ApiError(400, 'Use PATCH /contracts/:id/status to change contract status');
  }

  const agreedAmount = validatePositiveNumber(
    req.body.agreedAmount !== undefined ? req.body.agreedAmount : req.body.agreed_amount,
    'agreedAmount'
  );

  const contract = await Contract.findById(contractId);
  if (!contract) throw new ApiError(404, 'Contract not found');
  assertContractClientOrAdmin(contract, req.user);

  if (contract.status !== 'active') {
    throw new ApiError(409, `Only active contracts can be updated (status: ${contract.status})`);
  }

  const progress = await computeContractProgress(contractId);
  if (agreedAmount + 0.0001 < progress.allocatedAmount) {
    throw new ApiError(
      409,
      `agreedAmount (${agreedAmount}) cannot be lower than allocated milestones (${progress.allocatedAmount})`
    );
  }

  contract.agreedAmount = agreedAmount;
  await contract.save();
  const populated = await populateContract(Contract.findById(contractId));

  res.status(200).json({
    success: true,
    message: 'Contract updated successfully',
    data: {
      contract: { ...populated.toJSON(), progress },
    },
  });
});

const updateContractStatus = asyncHandler(async (req, res) => {
  const contractId = ensureObjectId(req.params.id, 'Contract ID');
  const targetStatus = validateEnumValue(
    req.body.status,
    ['completed', 'cancelled'],
    'status'
  );

  const updated = await runWithTransaction(async (session) => {
    const opts = session ? { session } : {};
    const contract = await Contract.findById(contractId, null, opts);
    if (!contract) throw new ApiError(404, 'Contract not found');
    assertContractClientOrAdmin(contract, req.user);

    if (contract.status !== 'active') {
      throw new ApiError(
        409,
        `Cannot transition contract from "${contract.status}" to "${targetStatus}"`
      );
    }

    const [totalMilestones, approvedMilestones] = await Promise.all([
      Milestone.countDocuments({ contract: contractId }, opts),
      Milestone.countDocuments({ contract: contractId, status: 'approved' }, opts),
    ]);

    if (targetStatus === 'completed') {
      if (totalMilestones > 0 && approvedMilestones < totalMilestones) {
        throw new ApiError(409, 'Cannot complete contract while unapproved milestones remain');
      }
      contract.status = 'completed';
      contract.completedAt = new Date();
      await contract.save(opts);
      await Gig.updateOne({ _id: contract.gig }, { $set: { status: 'completed' } }, opts);
    } else {
      if (approvedMilestones > 0) {
        throw new ApiError(
          409,
          'Cannot cancel a contract that already has approved milestones'
        );
      }
      contract.status = 'cancelled';
      await contract.save(opts);
      await Gig.updateOne({ _id: contract.gig }, { $set: { status: 'cancelled' } }, opts);
    }

    return contract._id;
  });

  const contract = await populateContract(Contract.findById(updated));
  const progress = await computeContractProgress(updated);

  res.status(200).json({
    success: true,
    message: `Contract marked as ${targetStatus}`,
    data: { contract: { ...contract.toJSON(), progress } },
  });
});

const deleteContract = asyncHandler(async (req, res) => {
  const contractId = ensureObjectId(req.params.id, 'Contract ID');

  await runWithTransaction(async (session) => {
    const opts = session ? { session } : {};
    const contract = await Contract.findById(contractId, null, opts);
    if (!contract) throw new ApiError(404, 'Contract not found');
    if (contract.status === 'completed') {
      throw new ApiError(409, 'Completed contracts cannot be deleted');
    }

    const approvedCount = await Milestone.countDocuments(
      { contract: contractId, status: 'approved' },
      opts
    );
    if (approvedCount > 0) {
      throw new ApiError(409, 'Cannot delete a contract that has approved milestones');
    }

    await Milestone.deleteMany({ contract: contractId }, opts);
    await Contract.deleteOne({ _id: contractId }, opts);
    await Gig.updateOne(
      { _id: contract.gig, status: 'in_progress' },
      { $set: { status: 'open' } },
      opts
    );
    await Bid.updateOne(
      { _id: contract.bid, status: 'accepted' },
      { $set: { status: 'pending' } },
      opts
    );
  });

  res.status(200).json({
    success: true,
    message: 'Contract deleted successfully',
  });
});

module.exports = {
  assertContractPartyOrAdmin,
  assertContractClientOrAdmin,
  computeContractProgress,
  listContracts,
  getContractById,
  createContract,
  updateContract,
  updateContractStatus,
  deleteContract,
};
