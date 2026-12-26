const { getDb, runInTransaction } = require('../config/database');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const {
  validatePositiveInteger,
  validateCreateBidInput,
  validateUpdateBidInput,
  validateBidStatusFilter,
} = require('../utils/validation.util');

const BID_DETAIL_SELECT = `
  SELECT
    b.id,
    b.gig_id,
    g.title AS gig_title,
    g.budget AS gig_budget,
    g.deadline AS gig_deadline,
    g.status AS gig_status,
    g.client_id,
    c.name AS client_name,
    b.freelancer_id,
    f.name AS freelancer_name,
    f.bio AS freelancer_bio,
    f.hourly_rate AS freelancer_hourly_rate,
    COALESCE((
      SELECT ROUND(AVG(r.rating), 2)
      FROM reviews r
      WHERE r.reviewee_id = f.id
    ), 0) AS freelancer_avg_rating,
    b.amount,
    b.delivery_days,
    b.proposal,
    b.status,
    b.created_at,
    b.updated_at
  FROM bids b
  INNER JOIN gigs g ON g.id = b.gig_id
  INNER JOIN users c ON c.id = g.client_id
  INNER JOIN users f ON f.id = b.freelancer_id
`;

async function fetchBidWithDetails(db, bidId) {
  return db.get(`${BID_DETAIL_SELECT} WHERE b.id = ?`, [bidId]);
}

const createBid = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.gigId, 'Gig ID');
  const { amount, deliveryDays, proposal } = validateCreateBidInput(req.body);

  const bid = await runInTransaction(async (db) => {
    const gig = await db.get(
      'SELECT id, client_id, status FROM gigs WHERE id = ?',
      [gigId]
    );
    if (!gig) {
      throw new ApiError(404, 'Gig not found');
    }

    if (gig.status !== 'open') {
      throw new ApiError(
        409,
        `Cannot bid on a gig with status "${gig.status}". Only open gigs accept bids`
      );
    }

    const existingContract = await db.get(
      'SELECT id FROM contracts WHERE gig_id = ?',
      [gigId]
    );
    if (existingContract) {
      throw new ApiError(409, 'Cannot bid on a gig that already has a contract');
    }

    if (Number(gig.client_id) === Number(req.user.id)) {
      throw new ApiError(403, 'You cannot bid on your own gig');
    }

    const duplicate = await db.get(
      'SELECT id FROM bids WHERE gig_id = ? AND freelancer_id = ?',
      [gigId, req.user.id]
    );
    if (duplicate) {
      throw new ApiError(409, 'You have already placed a bid on this gig');
    }

    const result = await db.run(
      `INSERT INTO bids (gig_id, freelancer_id, amount, delivery_days, proposal, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [gigId, req.user.id, amount, deliveryDays, proposal]
    );

    return fetchBidWithDetails(db, result.lastID);
  });

  res.status(201).json({
    success: true,
    message: 'Bid submitted successfully',
    data: { bid },
  });
});

const listBidsForGig = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.gigId, 'Gig ID');
  const statusFilter = validateBidStatusFilter(req.query.status);
  const db = getDb();

  const gig = await db.get('SELECT id, client_id FROM gigs WHERE id = ?', [gigId]);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }

  if (req.user.role !== 'admin' && Number(gig.client_id) !== Number(req.user.id)) {
    throw new ApiError(403, 'Access denied. You can only view bids on your own gigs');
  }

  const conditions = ['b.gig_id = ?'];
  const params = [gigId];

  if (statusFilter) {
    conditions.push('b.status = ?');
    params.push(statusFilter);
  }

  const bids = await db.all(
    `${BID_DETAIL_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY b.created_at DESC, b.id DESC`,
    params
  );

  res.status(200).json({
    success: true,
    data: { bids },
  });
});

const listMyBids = asyncHandler(async (req, res) => {
  const statusFilter = validateBidStatusFilter(req.query.status);
  const db = getDb();

  const conditions = ['b.freelancer_id = ?'];
  const params = [req.user.id];

  if (statusFilter) {
    conditions.push('b.status = ?');
    params.push(statusFilter);
  }

  const bids = await db.all(
    `${BID_DETAIL_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY b.created_at DESC, b.id DESC`,
    params
  );

  res.status(200).json({
    success: true,
    data: { bids },
  });
});

const listAllBids = asyncHandler(async (req, res) => {
  const statusFilter = validateBidStatusFilter(req.query.status);
  const gigId =
    req.query.gigId !== undefined && req.query.gigId !== ''
      ? validatePositiveInteger(req.query.gigId, 'gigId')
      : null;

  const db = getDb();
  const conditions = [];
  const params = [];

  if (statusFilter) {
    conditions.push('b.status = ?');
    params.push(statusFilter);
  }
  if (gigId !== null) {
    conditions.push('b.gig_id = ?');
    params.push(gigId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const bids = await db.all(
    `${BID_DETAIL_SELECT}
     ${whereClause}
     ORDER BY b.created_at DESC, b.id DESC`,
    params
  );

  res.status(200).json({
    success: true,
    data: { bids },
  });
});

const getBidById = asyncHandler(async (req, res) => {
  const bidId = validatePositiveInteger(req.params.id, 'Bid ID');
  const db = getDb();

  const bid = await fetchBidWithDetails(db, bidId);
  if (!bid) {
    throw new ApiError(404, 'Bid not found');
  }

  const isAdmin = req.user.role === 'admin';
  const isFreelancerOwner = Number(bid.freelancer_id) === Number(req.user.id);
  const isGigClientOwner = Number(bid.client_id) === Number(req.user.id);

  if (!isAdmin && !isFreelancerOwner && !isGigClientOwner) {
    throw new ApiError(403, 'Access denied. You are not authorized to view this bid');
  }

  res.status(200).json({
    success: true,
    data: { bid },
  });
});

const updateBid = asyncHandler(async (req, res) => {
  const bidId = validatePositiveInteger(req.params.id, 'Bid ID');
  const updates = validateUpdateBidInput(req.body);

  const bid = await runInTransaction(async (db) => {
    const existing = await db.get(
      `SELECT b.*, g.status AS gig_status
       FROM bids b
       INNER JOIN gigs g ON g.id = b.gig_id
       WHERE b.id = ?`,
      [bidId]
    );
    if (!existing) {
      throw new ApiError(404, 'Bid not found');
    }

    if (Number(existing.freelancer_id) !== Number(req.user.id)) {
      throw new ApiError(403, 'Access denied. You can only update your own bids');
    }

    if (existing.status !== 'pending') {
      throw new ApiError(
        409,
        `Only pending bids can be updated (current status: ${existing.status})`
      );
    }

    if (existing.gig_status !== 'open') {
      throw new ApiError(409, 'Cannot update a bid because the gig is no longer open');
    }

    const setClauses = [];
    const params = [];
    for (const column of ['amount', 'delivery_days', 'proposal']) {
      if (Object.prototype.hasOwnProperty.call(updates, column)) {
        setClauses.push(`${column} = ?`);
        params.push(updates[column]);
      }
    }
    setClauses.push('updated_at = CURRENT_TIMESTAMP');

    await db.run(`UPDATE bids SET ${setClauses.join(', ')} WHERE id = ?`, [
      ...params,
      bidId,
    ]);

    return fetchBidWithDetails(db, bidId);
  });

  res.status(200).json({
    success: true,
    message: 'Bid updated successfully',
    data: { bid },
  });
});

const withdrawBid = asyncHandler(async (req, res) => {
  const bidId = validatePositiveInteger(req.params.id, 'Bid ID');

  const bid = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT * FROM bids WHERE id = ?', [bidId]);
    if (!existing) {
      throw new ApiError(404, 'Bid not found');
    }

    if (Number(existing.freelancer_id) !== Number(req.user.id)) {
      throw new ApiError(403, 'Access denied. You can only withdraw your own bids');
    }

    if (existing.status !== 'pending') {
      throw new ApiError(
        409,
        `Only pending bids can be withdrawn (current status: ${existing.status})`
      );
    }

    await db.run(
      `UPDATE bids
       SET status = 'withdrawn', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'pending'`,
      [bidId]
    );

    return fetchBidWithDetails(db, bidId);
  });

  res.status(200).json({
    success: true,
    message: 'Bid withdrawn successfully',
    data: { bid },
  });
});

const deleteBid = asyncHandler(async (req, res) => {
  const bidId = validatePositiveInteger(req.params.id, 'Bid ID');

  await runInTransaction(async (db) => {
    const existing = await db.get('SELECT id, freelancer_id, status FROM bids WHERE id = ?', [
      bidId,
    ]);
    if (!existing) {
      throw new ApiError(404, 'Bid not found');
    }

    if (
      req.user.role !== 'admin' &&
      Number(existing.freelancer_id) !== Number(req.user.id)
    ) {
      throw new ApiError(403, 'Access denied. You can only delete your own bids');
    }

    const contract = await db.get('SELECT id FROM contracts WHERE bid_id = ?', [bidId]);
    if (contract || existing.status === 'accepted') {
      throw new ApiError(
        409,
        'Cannot delete an accepted bid that is linked to a contract'
      );
    }

    await db.run('DELETE FROM bids WHERE id = ?', [bidId]);
  });

  res.status(200).json({
    success: true,
    message: 'Bid deleted successfully',
  });
});

const acceptBid = asyncHandler(async (req, res) => {
  const bidId = validatePositiveInteger(req.params.id, 'Bid ID');

  const result = await runInTransaction(async (db) => {
    const target = await db.get(
      `SELECT
         b.id,
         b.gig_id,
         b.freelancer_id,
         b.amount,
         b.status AS bid_status,
         g.client_id,
         g.status AS gig_status
       FROM bids b
       INNER JOIN gigs g ON g.id = b.gig_id
       WHERE b.id = ?`,
      [bidId]
    );

    if (!target) {
      throw new ApiError(404, 'Bid not found');
    }

    if (Number(target.client_id) !== Number(req.user.id)) {
      throw new ApiError(
        403,
        'Access denied. Only the gig owner can accept a bid on this gig'
      );
    }

    if (target.bid_status !== 'pending') {
      throw new ApiError(
        409,
        `Only pending bids can be accepted (current status: ${target.bid_status})`
      );
    }

    if (target.gig_status !== 'open') {
      throw new ApiError(
        409,
        `Gig is not open for accepting bids (current status: ${target.gig_status})`
      );
    }

    const existingContract = await db.get(
      'SELECT id FROM contracts WHERE gig_id = ?',
      [target.gig_id]
    );
    if (existingContract) {
      throw new ApiError(409, 'A contract already exists for this gig');
    }

    // Step 1: Atomically lock the gig by transitioning open -> in_progress.
    const gigUpdate = await db.run(
      `UPDATE gigs
       SET status = 'in_progress', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'open'`,
      [target.gig_id]
    );
    if (gigUpdate.changes !== 1) {
      throw new ApiError(409, 'Gig is no longer open for bid acceptance');
    }

    // Step 2: Mark the chosen bid as accepted.
    const bidUpdate = await db.run(
      `UPDATE bids
       SET status = 'accepted', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'pending'`,
      [target.id]
    );
    if (bidUpdate.changes !== 1) {
      throw new ApiError(409, 'Bid is no longer pending');
    }

    // Step 3: Automatically reject all competing pending bids on the same gig.
    const rejectResult = await db.run(
      `UPDATE bids
       SET status = 'rejected', updated_at = CURRENT_TIMESTAMP
       WHERE gig_id = ? AND id <> ? AND status = 'pending'`,
      [target.gig_id, target.id]
    );

    // Step 4: Create the contract (UNIQUE(gig_id) and UNIQUE(bid_id) enforce 1-to-1 integrity).
    const contractInsert = await db.run(
      `INSERT INTO contracts (gig_id, bid_id, client_id, freelancer_id, agreed_amount, status)
       VALUES (?, ?, ?, ?, ?, 'active')`,
      [
        target.gig_id,
        target.id,
        target.client_id,
        target.freelancer_id,
        target.amount,
      ]
    );

    const acceptedBid = await fetchBidWithDetails(db, target.id);
    const contract = await db.get(
      `SELECT
         ct.id,
         ct.gig_id,
         g.title AS gig_title,
         ct.bid_id,
         ct.client_id,
         c.name AS client_name,
         ct.freelancer_id,
         f.name AS freelancer_name,
         ct.agreed_amount,
         ct.status,
         ct.started_at,
         ct.completed_at,
         ct.updated_at
       FROM contracts ct
       INNER JOIN gigs g ON g.id = ct.gig_id
       INNER JOIN users c ON c.id = ct.client_id
       INNER JOIN users f ON f.id = ct.freelancer_id
       WHERE ct.id = ?`,
      [contractInsert.lastID]
    );

    return {
      bid: acceptedBid,
      contract,
      rejected_competing_bids: rejectResult.changes,
    };
  });

  res.status(200).json({
    success: true,
    message: 'Bid accepted and contract created successfully',
    data: result,
  });
});

const rejectBid = asyncHandler(async (req, res) => {
  const bidId = validatePositiveInteger(req.params.id, 'Bid ID');

  const bid = await runInTransaction(async (db) => {
    const target = await db.get(
      `SELECT b.id, b.status AS bid_status, g.client_id
       FROM bids b
       INNER JOIN gigs g ON g.id = b.gig_id
       WHERE b.id = ?`,
      [bidId]
    );

    if (!target) {
      throw new ApiError(404, 'Bid not found');
    }

    if (Number(target.client_id) !== Number(req.user.id)) {
      throw new ApiError(
        403,
        'Access denied. Only the gig owner can reject a bid on this gig'
      );
    }

    if (target.bid_status !== 'pending') {
      throw new ApiError(
        409,
        `Only pending bids can be rejected (current status: ${target.bid_status})`
      );
    }

    await db.run(
      `UPDATE bids
       SET status = 'rejected', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'pending'`,
      [bidId]
    );

    return fetchBidWithDetails(db, bidId);
  });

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
