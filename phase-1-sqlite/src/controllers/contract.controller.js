const { getDb, runInTransaction } = require('../config/database');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const {
  validatePositiveInteger,
  validateContractStatusFilter,
  validateCreateContractInput,
  validateUpdateContractInput,
  validateContractStatusInput,
} = require('../utils/validation.util');

const CONTRACT_DETAIL_SELECT = `
  SELECT
    ct.id,
    ct.gig_id,
    g.title AS gig_title,
    g.status AS gig_status,
    ct.bid_id,
    ct.client_id,
    c.name AS client_name,
    ct.freelancer_id,
    f.name AS freelancer_name,
    ct.agreed_amount,
    ct.status,
    ct.started_at,
    ct.completed_at,
    ct.updated_at,
    (SELECT COUNT(*) FROM milestones m WHERE m.contract_id = ct.id) AS total_milestones,
    (SELECT COUNT(*) FROM milestones m WHERE m.contract_id = ct.id AND m.status = 'approved') AS approved_milestones,
    COALESCE((SELECT SUM(m.amount) FROM milestones m WHERE m.contract_id = ct.id), 0) AS allocated_amount,
    COALESCE((SELECT SUM(m.amount) FROM milestones m WHERE m.contract_id = ct.id AND m.status = 'approved'), 0) AS approved_amount
  FROM contracts ct
  INNER JOIN gigs g ON g.id = ct.gig_id
  INNER JOIN users c ON c.id = ct.client_id
  INNER JOIN users f ON f.id = ct.freelancer_id
`;

function withProgress(contract) {
  if (!contract) {
    return null;
  }
  const progressPercent =
    contract.total_milestones === 0
      ? 0
      : Math.round((contract.approved_milestones / contract.total_milestones) * 100);
  return {
    ...contract,
    progress_percent: progressPercent,
  };
}

async function fetchContractWithSummary(db, contractId) {
  const row = await db.get(`${CONTRACT_DETAIL_SELECT} WHERE ct.id = ?`, [contractId]);
  return withProgress(row);
}

function assertContractPartyOrAdmin(contract, user) {
  if (user.role === 'admin') {
    return;
  }
  const isClient = Number(contract.client_id) === Number(user.id);
  const isFreelancer = Number(contract.freelancer_id) === Number(user.id);
  if (!isClient && !isFreelancer) {
    throw new ApiError(403, 'Access denied. You are not a party to this contract');
  }
}

function assertContractClientOrAdmin(contract, user) {
  if (user.role === 'admin') {
    return;
  }
  if (Number(contract.client_id) !== Number(user.id)) {
    throw new ApiError(
      403,
      'Access denied. Only the contract client or an admin can perform this action'
    );
  }
}

const listContracts = asyncHandler(async (req, res) => {
  const statusFilter = validateContractStatusFilter(req.query.status);
  const db = getDb();

  const conditions = [];
  const params = [];

  if (req.user.role !== 'admin') {
    conditions.push('(ct.client_id = ? OR ct.freelancer_id = ?)');
    params.push(req.user.id, req.user.id);
  }

  if (statusFilter) {
    conditions.push('ct.status = ?');
    params.push(statusFilter);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.all(
    `${CONTRACT_DETAIL_SELECT}
     ${whereClause}
     ORDER BY ct.started_at DESC, ct.id DESC`,
    params
  );

  res.status(200).json({
    success: true,
    data: {
      contracts: rows.map(withProgress),
    },
  });
});

const getContractById = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.id, 'Contract ID');
  const db = getDb();

  const contract = await fetchContractWithSummary(db, contractId);
  if (!contract) {
    throw new ApiError(404, 'Contract not found');
  }

  assertContractPartyOrAdmin(contract, req.user);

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
     WHERE contract_id = ?
     ORDER BY id ASC`,
    [contractId]
  );

  res.status(200).json({
    success: true,
    data: {
      contract: {
        ...contract,
        milestones,
      },
    },
  });
});

// Admin-only direct creation for full CRUD completeness.
// Clients normally create contracts by accepting a bid via PATCH /api/v1/bids/:id/accept.
const createContract = asyncHandler(async (req, res) => {
  const { bidId, agreedAmount } = validateCreateContractInput(req.body);

  const contract = await runInTransaction(async (db) => {
    const bid = await db.get(
      `SELECT b.*, g.client_id, g.status AS gig_status
       FROM bids b
       INNER JOIN gigs g ON g.id = b.gig_id
       WHERE b.id = ?`,
      [bidId]
    );
    if (!bid) {
      throw new ApiError(404, 'Bid not found');
    }
    if (bid.status !== 'pending') {
      throw new ApiError(409, `Bid must be pending to create a contract (status: ${bid.status})`);
    }
    if (bid.gig_status !== 'open') {
      throw new ApiError(409, `Gig must be open to create a contract (status: ${bid.gig_status})`);
    }

    const existingContract = await db.get(
      'SELECT id FROM contracts WHERE gig_id = ? OR bid_id = ?',
      [bid.gig_id, bid.id]
    );
    if (existingContract) {
      throw new ApiError(409, 'A contract already exists for this gig or bid');
    }

    const gigUpdate = await db.run(
      `UPDATE gigs SET status = 'in_progress', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'open'`,
      [bid.gig_id]
    );
    if (gigUpdate.changes !== 1) {
      throw new ApiError(409, 'Gig is no longer open');
    }

    await db.run(
      `UPDATE bids SET status = 'accepted', updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [bid.id]
    );
    await db.run(
      `UPDATE bids SET status = 'rejected', updated_at = CURRENT_TIMESTAMP
       WHERE gig_id = ? AND id <> ? AND status = 'pending'`,
      [bid.gig_id, bid.id]
    );

    const amount = agreedAmount !== null ? agreedAmount : bid.amount;
    const insert = await db.run(
      `INSERT INTO contracts (gig_id, bid_id, client_id, freelancer_id, agreed_amount, status)
       VALUES (?, ?, ?, ?, ?, 'active')`,
      [bid.gig_id, bid.id, bid.client_id, bid.freelancer_id, amount]
    );

    return fetchContractWithSummary(db, insert.lastID);
  });

  res.status(201).json({
    success: true,
    message: 'Contract created successfully',
    data: { contract },
  });
});

const updateContract = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.id, 'Contract ID');
  const { agreed_amount: newAgreedAmount } = validateUpdateContractInput(req.body);

  const contract = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT * FROM contracts WHERE id = ?', [contractId]);
    if (!existing) {
      throw new ApiError(404, 'Contract not found');
    }

    assertContractClientOrAdmin(existing, req.user);

    if (existing.status !== 'active') {
      throw new ApiError(
        409,
        `Only active contracts can be updated (current status: ${existing.status})`
      );
    }

    const allocatedRow = await db.get(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM milestones WHERE contract_id = ?',
      [contractId]
    );
    if (newAgreedAmount + 0.0001 < allocatedRow.total) {
      throw new ApiError(
        409,
        `agreed_amount (${newAgreedAmount}) cannot be lower than allocated milestones (${allocatedRow.total})`
      );
    }

    await db.run(
      `UPDATE contracts
       SET agreed_amount = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [newAgreedAmount, contractId]
    );

    return fetchContractWithSummary(db, contractId);
  });

  res.status(200).json({
    success: true,
    message: 'Contract updated successfully',
    data: { contract },
  });
});

const updateContractStatus = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.id, 'Contract ID');
  const targetStatus = validateContractStatusInput(req.body);

  const contract = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT * FROM contracts WHERE id = ?', [contractId]);
    if (!existing) {
      throw new ApiError(404, 'Contract not found');
    }

    assertContractClientOrAdmin(existing, req.user);

    if (existing.status !== 'active') {
      throw new ApiError(
        409,
        `Cannot transition contract from "${existing.status}" to "${targetStatus}"`
      );
    }

    const milestoneStats = await db.get(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved
       FROM milestones
       WHERE contract_id = ?`,
      [contractId]
    );

    const totalMilestones = milestoneStats.total || 0;
    const approvedMilestones = milestoneStats.approved || 0;

    if (targetStatus === 'completed') {
      if (totalMilestones === 0) {
        throw new ApiError(
          409,
          'Cannot complete contract without at least one approved milestone'
        );
      }
      if (approvedMilestones < totalMilestones) {
        throw new ApiError(
          409,
          'Cannot complete contract while unapproved milestones remain'
        );
      }

      await db.run(
        `UPDATE contracts
         SET status = 'completed',
             completed_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [contractId]
      );
      await db.run(
        `UPDATE gigs
         SET status = 'completed', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [existing.gig_id]
      );
    } else if (targetStatus === 'cancelled') {
      if (approvedMilestones > 0) {
        throw new ApiError(
          409,
          'Cannot cancel a contract that already has approved milestones'
        );
      }

      await db.run(
        `UPDATE contracts
         SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [contractId]
      );
      await db.run(
        `UPDATE gigs
         SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [existing.gig_id]
      );
    }

    return fetchContractWithSummary(db, contractId);
  });

  res.status(200).json({
    success: true,
    message: `Contract marked as ${targetStatus}`,
    data: { contract },
  });
});

const deleteContract = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.id, 'Contract ID');

  await runInTransaction(async (db) => {
    const existing = await db.get('SELECT * FROM contracts WHERE id = ?', [contractId]);
    if (!existing) {
      throw new ApiError(404, 'Contract not found');
    }

    if (existing.status === 'completed') {
      throw new ApiError(409, 'Completed contracts cannot be deleted');
    }

    const approvedRow = await db.get(
      `SELECT COUNT(*) AS approved
       FROM milestones
       WHERE contract_id = ? AND status = 'approved'`,
      [contractId]
    );
    if (approvedRow.approved > 0) {
      throw new ApiError(
        409,
        'Cannot delete a contract that has approved milestones'
      );
    }

    await db.run('DELETE FROM contracts WHERE id = ?', [contractId]);

    // Reopen gig & reset accepted bid back to pending only if gig is still in_progress.
    await db.run(
      `UPDATE gigs
       SET status = 'open', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'in_progress'`,
      [existing.gig_id]
    );
    await db.run(
      `UPDATE bids
       SET status = 'pending', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'accepted'`,
      [existing.bid_id]
    );
  });

  res.status(200).json({
    success: true,
    message: 'Contract deleted successfully',
  });
});

module.exports = {
  fetchContractWithSummary,
  assertContractPartyOrAdmin,
  assertContractClientOrAdmin,
  listContracts,
  getContractById,
  createContract,
  updateContract,
  updateContractStatus,
  deleteContract,
};
