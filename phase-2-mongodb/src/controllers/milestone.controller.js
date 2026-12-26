const Milestone = require('../models/Milestone.model');
const Contract = require('../models/Contract.model');
const Gig = require('../models/Gig.model');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { runWithTransaction } = require('../config/db');
const {
  assertContractPartyOrAdmin,
  assertContractClientOrAdmin,
  computeContractProgress,
} = require('./contract.controller');
const {
  ensureObjectId,
  requireNonEmptyString,
  validatePositiveNumber,
  validateOptionalDate,
  validateEnumValue,
} = require('../utils/validation.util');
const { parsePagination, buildPaginationMeta } = require('../utils/query.util');

const MILESTONE_STATUSES = ['pending', 'submitted', 'approved', 'rejected'];

const listMilestonesForContract = asyncHandler(async (req, res) => {
  const contractId = ensureObjectId(req.params.contractId, 'Contract ID');
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20 });

  const contract = await Contract.findById(contractId);
  if (!contract) throw new ApiError(404, 'Contract not found');
  assertContractPartyOrAdmin(contract, req.user);

  const filter = { contract: contractId };
  if (req.query.status) {
    filter.status = validateEnumValue(req.query.status, MILESTONE_STATUSES, 'status');
  }

  const [total, milestones, progress] = await Promise.all([
    Milestone.countDocuments(filter),
    Milestone.find(filter).sort({ createdAt: 1, _id: 1 }).skip(skip).limit(limit),
    computeContractProgress(contractId),
  ]);

  res.status(200).json({
    success: true,
    data: {
      contractSummary: { id: contract._id, status: contract.status, agreedAmount: contract.agreedAmount, ...progress },
      milestones,
      pagination: buildPaginationMeta(page, limit, total),
    },
  });
});

const getMilestoneById = asyncHandler(async (req, res) => {
  const milestoneId = ensureObjectId(req.params.id, 'Milestone ID');
  const milestone = await Milestone.findById(milestoneId).populate({
    path: 'contract',
    select: 'client freelancer status agreedAmount gig',
  });
  if (!milestone) throw new ApiError(404, 'Milestone not found');
  assertContractPartyOrAdmin(milestone.contract, req.user);

  res.status(200).json({
    success: true,
    data: { milestone },
  });
});

const createMilestone = asyncHandler(async (req, res) => {
  const contractId = ensureObjectId(req.params.contractId, 'Contract ID');
  const title = requireNonEmptyString(req.body.title, 'Title', { min: 3, max: 150 });
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
  const amount = validatePositiveNumber(req.body.amount, 'Amount');
  const dueDate = validateOptionalDate(req.body.dueDate ?? req.body.due_date, 'dueDate');

  const contract = await Contract.findById(contractId);
  if (!contract) throw new ApiError(404, 'Contract not found');
  assertContractClientOrAdmin(contract, req.user);

  if (contract.status !== 'active') {
    throw new ApiError(409, `Cannot add milestones to contract with status "${contract.status}"`);
  }

  const progress = await computeContractProgress(contractId);
  if (progress.allocatedAmount + amount > contract.agreedAmount + 0.0001) {
    throw new ApiError(
      409,
      `Milestone total (${progress.allocatedAmount + amount}) exceeds contract agreedAmount (${contract.agreedAmount})`
    );
  }

  const milestone = await Milestone.create({
    contract: contractId,
    title,
    description,
    amount,
    dueDate,
    status: 'pending',
  });

  const updatedProgress = await computeContractProgress(contractId);

  res.status(201).json({
    success: true,
    message: 'Milestone created successfully',
    data: { milestone, contractProgress: updatedProgress },
  });
});

const updateMilestone = asyncHandler(async (req, res) => {
  const milestoneId = ensureObjectId(req.params.id, 'Milestone ID');
  if (req.body.status !== undefined) {
    throw new ApiError(400, 'Use submit, approve, or reject endpoints to update status');
  }

  const milestone = await Milestone.findById(milestoneId);
  if (!milestone) throw new ApiError(404, 'Milestone not found');

  const contract = await Contract.findById(milestone.contract);
  if (!contract) throw new ApiError(404, 'Associated contract not found');
  assertContractClientOrAdmin(contract, req.user);

  if (contract.status !== 'active') {
    throw new ApiError(409, 'Cannot edit milestones on an inactive contract');
  }
  if (!['pending', 'rejected'].includes(milestone.status)) {
    throw new ApiError(
      409,
      `Only pending or rejected milestones can be edited (status: ${milestone.status})`
    );
  }

  let changed = false;
  if (req.body.title !== undefined) {
    milestone.title = requireNonEmptyString(req.body.title, 'Title', { min: 3, max: 150 });
    changed = true;
  }
  if (req.body.description !== undefined) {
    if (typeof req.body.description !== 'string') {
      throw new ApiError(400, 'Description must be a string');
    }
    milestone.description = req.body.description.trim();
    changed = true;
  }
  if (req.body.dueDate !== undefined || req.body.due_date !== undefined) {
    milestone.dueDate = validateOptionalDate(req.body.dueDate ?? req.body.due_date, 'dueDate');
    changed = true;
  }
  if (req.body.amount !== undefined) {
    const newAmount = validatePositiveNumber(req.body.amount, 'Amount');
    const others = await Milestone.find({ contract: contract._id, _id: { $ne: milestone._id } }).select(
      'amount'
    );
    const otherTotal = others.reduce((sum, m) => sum + m.amount, 0);
    if (otherTotal + newAmount > contract.agreedAmount + 0.0001) {
      throw new ApiError(
        409,
        `Updated milestone total (${otherTotal + newAmount}) exceeds agreedAmount (${contract.agreedAmount})`
      );
    }
    milestone.amount = newAmount;
    changed = true;
  }
  if (!changed) {
    throw new ApiError(400, 'Provide at least one field to update');
  }

  await milestone.save();

  res.status(200).json({
    success: true,
    message: 'Milestone updated successfully',
    data: { milestone },
  });
});

const deleteMilestone = asyncHandler(async (req, res) => {
  const milestoneId = ensureObjectId(req.params.id, 'Milestone ID');
  const milestone = await Milestone.findById(milestoneId);
  if (!milestone) throw new ApiError(404, 'Milestone not found');

  const contract = await Contract.findById(milestone.contract);
  if (!contract) throw new ApiError(404, 'Associated contract not found');
  assertContractClientOrAdmin(contract, req.user);

  if (contract.status !== 'active') {
    throw new ApiError(409, 'Cannot delete milestones from an inactive contract');
  }
  if (!['pending', 'rejected'].includes(milestone.status)) {
    throw new ApiError(409, `Cannot delete a milestone with status "${milestone.status}"`);
  }

  await milestone.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Milestone deleted successfully',
  });
});

const submitMilestone = asyncHandler(async (req, res) => {
  const milestoneId = ensureObjectId(req.params.id, 'Milestone ID');
  const deliverablePath = requireNonEmptyString(
    req.body.deliverablePath ?? req.body.deliverable_path ?? req.body.deliverable,
    'deliverablePath',
    { min: 3, max: 500 }
  );

  const milestone = await Milestone.findById(milestoneId);
  if (!milestone) throw new ApiError(404, 'Milestone not found');

  const contract = await Contract.findById(milestone.contract);
  if (!contract) throw new ApiError(404, 'Associated contract not found');

  if (contract.freelancer.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'Access denied. Only the assigned freelancer can submit work');
  }
  if (contract.status !== 'active') {
    throw new ApiError(409, 'Cannot submit work on an inactive contract');
  }
  if (!['pending', 'rejected'].includes(milestone.status)) {
    throw new ApiError(
      409,
      `Only pending or rejected milestones can be submitted (status: ${milestone.status})`
    );
  }

  milestone.deliverablePath = deliverablePath;
  milestone.status = 'submitted';
  milestone.submittedAt = new Date();
  milestone.approvedAt = null;
  await milestone.save();

  res.status(200).json({
    success: true,
    message: 'Milestone deliverable submitted successfully',
    data: { milestone },
  });
});

const approveMilestone = asyncHandler(async (req, res) => {
  const milestoneId = ensureObjectId(req.params.id, 'Milestone ID');

  const outcome = await runWithTransaction(async (session) => {
    const opts = session ? { session } : {};
    const milestone = await Milestone.findById(milestoneId, null, opts);
    if (!milestone) throw new ApiError(404, 'Milestone not found');

    const contract = await Contract.findById(milestone.contract, null, opts);
    if (!contract) throw new ApiError(404, 'Associated contract not found');
    assertContractClientOrAdmin(contract, req.user);

    if (contract.status !== 'active') {
      throw new ApiError(409, 'Cannot approve milestones on an inactive contract');
    }
    if (milestone.status !== 'submitted') {
      throw new ApiError(
        409,
        `Only submitted milestones can be approved (status: ${milestone.status})`
      );
    }

    const updatedMilestone = await Milestone.findOneAndUpdate(
      { _id: milestone._id, status: 'submitted' },
      { $set: { status: 'approved', approvedAt: new Date() } },
      { returnDocument: 'after', ...opts }
    );
    if (!updatedMilestone) {
      throw new ApiError(409, 'Milestone is no longer submitted');
    }

    const [total, unapproved] = await Promise.all([
      Milestone.countDocuments({ contract: contract._id }, opts),
      Milestone.countDocuments({ contract: contract._id, status: { $ne: 'approved' } }, opts),
    ]);

    let contractAutoCompleted = false;
    if (total > 0 && unapproved === 0) {
      await Contract.updateOne(
        { _id: contract._id, status: 'active' },
        { $set: { status: 'completed', completedAt: new Date() } },
        opts
      );
      await Gig.updateOne({ _id: contract.gig }, { $set: { status: 'completed' } }, opts);
      contractAutoCompleted = true;
    }

    return {
      milestone: updatedMilestone,
      contractId: contract._id,
      contractAutoCompleted,
    };
  });

  const progress = await computeContractProgress(outcome.contractId);
  const contract = await Contract.findById(outcome.contractId).select('status completedAt agreedAmount');

  res.status(200).json({
    success: true,
    message: outcome.contractAutoCompleted
      ? 'Milestone approved and contract automatically completed'
      : 'Milestone approved successfully',
    data: {
      milestone: outcome.milestone,
      contract: { ...contract.toJSON(), progress },
      contractAutoCompleted: outcome.contractAutoCompleted,
    },
  });
});

const rejectMilestone = asyncHandler(async (req, res) => {
  const milestoneId = ensureObjectId(req.params.id, 'Milestone ID');
  const milestone = await Milestone.findById(milestoneId);
  if (!milestone) throw new ApiError(404, 'Milestone not found');

  const contract = await Contract.findById(milestone.contract);
  if (!contract) throw new ApiError(404, 'Associated contract not found');
  assertContractClientOrAdmin(contract, req.user);

  if (contract.status !== 'active') {
    throw new ApiError(409, 'Cannot reject milestones on an inactive contract');
  }
  if (milestone.status !== 'submitted') {
    throw new ApiError(
      409,
      `Only submitted milestones can be rejected (status: ${milestone.status})`
    );
  }

  milestone.status = 'rejected';
  milestone.approvedAt = null;
  await milestone.save();

  res.status(200).json({
    success: true,
    message: 'Milestone deliverable rejected; freelancer may resubmit',
    data: { milestone },
  });
});

module.exports = {
  listMilestonesForContract,
  getMilestoneById,
  createMilestone,
  updateMilestone,
  deleteMilestone,
  submitMilestone,
  approveMilestone,
  rejectMilestone,
};
