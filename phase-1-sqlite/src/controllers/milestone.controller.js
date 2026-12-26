const { getDb, runInTransaction } = require('../config/database');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const {
  fetchContractWithSummary,
  assertContractPartyOrAdmin,
  assertContractClientOrAdmin,
} = require('./contract.controller');
const {
  validatePositiveInteger,
  validateMilestoneStatusFilter,
  validateCreateMilestoneInput,
  validateUpdateMilestoneInput,
  validateSubmitMilestoneInput,
} = require('../utils/validation.util');

async function fetchMilestoneWithContract(db, milestoneId) {
  return db.get(
    `SELECT
       m.*,
       ct.client_id,
       ct.freelancer_id,
       ct.agreed_amount AS contract_agreed_amount,
       ct.status AS contract_status,
       ct.gig_id
     FROM milestones m
     INNER JOIN contracts ct ON ct.id = m.contract_id
     WHERE m.id = ?`,
    [milestoneId]
  );
}

function stripContractMeta(row) {
  if (!row) {
    return null;
  }
  const {
    client_id: _c,
    freelancer_id: _f,
    contract_agreed_amount: _a,
    contract_status: _s,
    gig_id: _g,
    ...milestone
  } = row;
  return milestone;
}

const listMilestonesForContract = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.contractId, 'Contract ID');
  const statusFilter = validateMilestoneStatusFilter(req.query.status);
  const db = getDb();

  const contract = await fetchContractWithSummary(db, contractId);
  if (!contract) {
    throw new ApiError(404, 'Contract not found');
  }

  assertContractPartyOrAdmin(contract, req.user);

  const conditions = ['contract_id = ?'];
  const params = [contractId];
  if (statusFilter) {
    conditions.push('status = ?');
    params.push(statusFilter);
  }

  const milestones = await db.all(
    `SELECT
       id,
       contract_id,
       title,
       description,
       amount,
       due_date,
       status,
       deliverable_path,
       submitted_at,
       approved_at,
       created_at,
       updated_at
     FROM milestones
     WHERE ${conditions.join(' AND ')}
     ORDER BY id ASC`,
    params
  );

  res.status(200).json({
    success: true,
    data: {
      contract_summary: {
        id: contract.id,
        status: contract.status,
        agreed_amount: contract.agreed_amount,
        allocated_amount: contract.allocated_amount,
        approved_amount: contract.approved_amount,
        total_milestones: contract.total_milestones,
        approved_milestones: contract.approved_milestones,
        progress_percent: contract.progress_percent,
      },
      milestones,
    },
  });
});

const getMilestoneById = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');
  const db = getDb();

  const record = await fetchMilestoneWithContract(db, milestoneId);
  if (!record) {
    throw new ApiError(404, 'Milestone not found');
  }

  assertContractPartyOrAdmin(record, req.user);

  res.status(200).json({
    success: true,
    data: {
      milestone: stripContractMeta(record),
    },
  });
});

const createMilestone = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.contractId, 'Contract ID');
  const { title, description, amount, dueDate } = validateCreateMilestoneInput(req.body);

  const result = await runInTransaction(async (db) => {
    const contract = await db.get('SELECT * FROM contracts WHERE id = ?', [contractId]);
    if (!contract) {
      throw new ApiError(404, 'Contract not found');
    }

    assertContractClientOrAdmin(contract, req.user);

    if (contract.status !== 'active') {
      throw new ApiError(
        409,
        `Cannot add milestones to a contract with status "${contract.status}"`
      );
    }

    const allocatedRow = await db.get(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM milestones WHERE contract_id = ?',
      [contractId]
    );
    if (allocatedRow.total + amount > contract.agreed_amount + 0.0001) {
      throw new ApiError(
        409,
        `Milestone total (${allocatedRow.total + amount}) exceeds contract agreed_amount (${contract.agreed_amount})`
      );
    }

    const insert = await db.run(
      `INSERT INTO milestones (contract_id, title, description, amount, due_date, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [contractId, title, description, amount, dueDate]
    );

    const milestone = await db.get('SELECT * FROM milestones WHERE id = ?', [
      insert.lastID,
    ]);
    const contractSummary = await fetchContractWithSummary(db, contractId);

    return { milestone, contract: contractSummary };
  });

  res.status(201).json({
    success: true,
    message: 'Milestone created successfully',
    data: result,
  });
});

const updateMilestone = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');
  const updates = validateUpdateMilestoneInput(req.body);

  const milestone = await runInTransaction(async (db) => {
    const existing = await fetchMilestoneWithContract(db, milestoneId);
    if (!existing) {
      throw new ApiError(404, 'Milestone not found');
    }

    assertContractClientOrAdmin(existing, req.user);

    if (existing.contract_status !== 'active') {
      throw new ApiError(409, 'Cannot edit milestones on a closed contract');
    }

    if (!['pending', 'rejected'].includes(existing.status)) {
      throw new ApiError(
        409,
        `Only pending or rejected milestones can be updated (current status: ${existing.status})`
      );
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'amount')) {
      const otherRow = await db.get(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM milestones
         WHERE contract_id = ? AND id <> ?`,
        [existing.contract_id, milestoneId]
      );
      if (otherRow.total + updates.amount > existing.contract_agreed_amount + 0.0001) {
        throw new ApiError(
          409,
          `Updated milestone total (${otherRow.total + updates.amount}) exceeds contract agreed_amount (${existing.contract_agreed_amount})`
        );
      }
    }

    const setClauses = [];
    const params = [];
    for (const column of ['title', 'description', 'amount', 'due_date']) {
      if (Object.prototype.hasOwnProperty.call(updates, column)) {
        setClauses.push(`${column} = ?`);
        params.push(updates[column]);
      }
    }
    setClauses.push('updated_at = CURRENT_TIMESTAMP');

    await db.run(`UPDATE milestones SET ${setClauses.join(', ')} WHERE id = ?`, [
      ...params,
      milestoneId,
    ]);

    return db.get('SELECT * FROM milestones WHERE id = ?', [milestoneId]);
  });

  res.status(200).json({
    success: true,
    message: 'Milestone updated successfully',
    data: { milestone },
  });
});

const deleteMilestone = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');

  await runInTransaction(async (db) => {
    const existing = await fetchMilestoneWithContract(db, milestoneId);
    if (!existing) {
      throw new ApiError(404, 'Milestone not found');
    }

    assertContractClientOrAdmin(existing, req.user);

    if (existing.contract_status !== 'active') {
      throw new ApiError(409, 'Cannot delete milestones from a closed contract');
    }

    if (!['pending', 'rejected'].includes(existing.status)) {
      throw new ApiError(
        409,
        `Cannot delete a milestone with status "${existing.status}"`
      );
    }

    await db.run('DELETE FROM milestones WHERE id = ?', [milestoneId]);
  });

  res.status(200).json({
    success: true,
    message: 'Milestone deleted successfully',
  });
});

const submitMilestone = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');
  const { deliverablePath } = validateSubmitMilestoneInput(req.body);

  const milestone = await runInTransaction(async (db) => {
    const existing = await fetchMilestoneWithContract(db, milestoneId);
    if (!existing) {
      throw new ApiError(404, 'Milestone not found');
    }

    if (Number(existing.freelancer_id) !== Number(req.user.id)) {
      throw new ApiError(
        403,
        'Access denied. Only the assigned freelancer can submit deliverables'
      );
    }

    if (existing.contract_status !== 'active') {
      throw new ApiError(409, 'Cannot submit deliverables for an inactive contract');
    }

    if (!['pending', 'rejected'].includes(existing.status)) {
      throw new ApiError(
        409,
        `Only pending or rejected milestones can be submitted (current status: ${existing.status})`
      );
    }

    await db.run(
      `UPDATE milestones
       SET status = 'submitted',
           deliverable_path = ?,
           submitted_at = CURRENT_TIMESTAMP,
           approved_at = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [deliverablePath, milestoneId]
    );

    return db.get('SELECT * FROM milestones WHERE id = ?', [milestoneId]);
  });

  res.status(200).json({
    success: true,
    message: 'Milestone deliverable submitted successfully',
    data: { milestone },
  });
});

const approveMilestone = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');

  const result = await runInTransaction(async (db) => {
    const existing = await fetchMilestoneWithContract(db, milestoneId);
    if (!existing) {
      throw new ApiError(404, 'Milestone not found');
    }

    assertContractClientOrAdmin(existing, req.user);

    if (existing.contract_status !== 'active') {
      throw new ApiError(409, 'Cannot approve milestones on an inactive contract');
    }

    if (existing.status !== 'submitted') {
      throw new ApiError(
        409,
        `Only submitted milestones can be approved (current status: ${existing.status})`
      );
    }

    const update = await db.run(
      `UPDATE milestones
       SET status = 'approved',
           approved_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'submitted'`,
      [milestoneId]
    );
    if (update.changes !== 1) {
      throw new ApiError(409, 'Milestone is no longer in submitted state');
    }

    const stats = await db.get(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status <> 'approved' THEN 1 ELSE 0 END) AS unapproved
       FROM milestones
       WHERE contract_id = ?`,
      [existing.contract_id]
    );

    let contractAutoCompleted = false;
    if (stats.total > 0 && stats.unapproved === 0) {
      await db.run(
        `UPDATE contracts
         SET status = 'completed',
             completed_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND status = 'active'`,
        [existing.contract_id]
      );
      await db.run(
        `UPDATE gigs
         SET status = 'completed', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [existing.gig_id]
      );
      contractAutoCompleted = true;
    }

    const milestone = await db.get('SELECT * FROM milestones WHERE id = ?', [
      milestoneId,
    ]);
    const contract = await fetchContractWithSummary(db, existing.contract_id);

    return {
      milestone,
      contract,
      contract_auto_completed: contractAutoCompleted,
    };
  });

  res.status(200).json({
    success: true,
    message: result.contract_auto_completed
      ? 'Milestone approved and contract automatically completed'
      : 'Milestone approved successfully',
    data: result,
  });
});

const rejectMilestone = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');

  const milestone = await runInTransaction(async (db) => {
    const existing = await fetchMilestoneWithContract(db, milestoneId);
    if (!existing) {
      throw new ApiError(404, 'Milestone not found');
    }

    assertContractClientOrAdmin(existing, req.user);

    if (existing.contract_status !== 'active') {
      throw new ApiError(409, 'Cannot reject milestones on an inactive contract');
    }

    if (existing.status !== 'submitted') {
      throw new ApiError(
        409,
        `Only submitted milestones can be rejected (current status: ${existing.status})`
      );
    }

    await db.run(
      `UPDATE milestones
       SET status = 'rejected',
           approved_at = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'submitted'`,
      [milestoneId]
    );

    return db.get('SELECT * FROM milestones WHERE id = ?', [milestoneId]);
  });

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
