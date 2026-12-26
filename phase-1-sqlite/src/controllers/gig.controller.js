const { getDb, runInTransaction } = require('../config/database');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { ensureSkillsExist } = require('./skill.controller');
const {
  validatePositiveInteger,
  validateSkillIds,
  validateCreateGigInput,
  validateUpdateGigInput,
  validateGigListQuery,
} = require('../utils/validation.util');

async function attachSkillsToGigs(db, gigs) {
  if (!gigs || gigs.length === 0) {
    return [];
  }
  const gigIds = gigs.map((g) => g.id);
  const placeholders = gigIds.map(() => '?').join(', ');

  const rows = await db.all(
    `SELECT gs.gig_id, s.id, s.name
     FROM gig_skills gs
     INNER JOIN skills s ON s.id = gs.skill_id
     WHERE gs.gig_id IN (${placeholders})
     ORDER BY s.name ASC`,
    gigIds
  );

  const skillMap = new Map();
  for (const row of rows) {
    if (!skillMap.has(row.gig_id)) {
      skillMap.set(row.gig_id, []);
    }
    skillMap.get(row.gig_id).push({ id: row.id, name: row.name });
  }

  return gigs.map((gig) => ({
    ...gig,
    skills: skillMap.get(gig.id) || [],
  }));
}

async function fetchGigWithDetails(db, gigId) {
  const gig = await db.get(
    `SELECT
       g.id,
       g.client_id,
       u.name AS client_name,
       g.title,
       g.description,
       g.budget,
       g.deadline,
       g.status,
       g.attachment_path,
       g.created_at,
       g.updated_at,
       (SELECT COUNT(*) FROM bids b WHERE b.gig_id = g.id) AS bid_count
     FROM gigs g
     INNER JOIN users u ON u.id = g.client_id
     WHERE g.id = ?`,
    [gigId]
  );

  if (!gig) {
    return null;
  }

  const [enriched] = await attachSkillsToGigs(db, [gig]);
  return enriched;
}

function assertGigOwnership(gig, user) {
  if (user.role === 'admin') {
    return;
  }
  if (Number(gig.client_id) !== Number(user.id)) {
    throw new ApiError(403, 'Access denied. You can only modify your own gigs');
  }
}

const listGigs = asyncHandler(async (req, res) => {
  const filters = validateGigListQuery(req.query);
  const db = getDb();

  const conditions = [];
  const params = [];

  if (filters.search) {
    conditions.push('(g.title LIKE ? OR g.description LIKE ?)');
    const pattern = `%${filters.search}%`;
    params.push(pattern, pattern);
  }
  if (filters.status) {
    conditions.push('g.status = ?');
    params.push(filters.status);
  }
  if (filters.minBudget !== null) {
    conditions.push('g.budget >= ?');
    params.push(filters.minBudget);
  }
  if (filters.maxBudget !== null) {
    conditions.push('g.budget <= ?');
    params.push(filters.maxBudget);
  }
  if (filters.clientId !== null) {
    conditions.push('g.client_id = ?');
    params.push(filters.clientId);
  }
  if (filters.skillId !== null) {
    conditions.push(
      'EXISTS (SELECT 1 FROM gig_skills gs WHERE gs.gig_id = g.id AND gs.skill_id = ?)'
    );
    params.push(filters.skillId);
  }
  if (filters.skill) {
    conditions.push(
      `EXISTS (
         SELECT 1
         FROM gig_skills gs
         INNER JOIN skills s ON s.id = gs.skill_id
         WHERE gs.gig_id = g.id AND s.name = ?
       )`
    );
    params.push(filters.skill);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRow = await db.get(
    `SELECT COUNT(*) AS total FROM gigs g ${whereClause}`,
    params
  );
  const total = countRow.total;
  const totalPages = total === 0 ? 0 : Math.ceil(total / filters.limit);

  // filters.orderBy comes strictly from an internal allowlist map (safe from SQL injection).
  const gigs = await db.all(
    `SELECT
       g.id,
       g.client_id,
       u.name AS client_name,
       g.title,
       g.description,
       g.budget,
       g.deadline,
       g.status,
       g.attachment_path,
       g.created_at,
       g.updated_at,
       (SELECT COUNT(*) FROM bids b WHERE b.gig_id = g.id) AS bid_count
     FROM gigs g
     INNER JOIN users u ON u.id = g.client_id
     ${whereClause}
     ORDER BY ${filters.orderBy}
     LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );

  const enrichedGigs = await attachSkillsToGigs(db, gigs);

  res.status(200).json({
    success: true,
    data: {
      gigs: enrichedGigs,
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

const getGigById = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');
  const db = getDb();

  const gig = await fetchGigWithDetails(db, gigId);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }

  res.status(200).json({
    success: true,
    data: { gig },
  });
});

const createGig = asyncHandler(async (req, res) => {
  const { title, description, budget, deadline, skillIds } = validateCreateGigInput(req.body);

  const gig = await runInTransaction(async (db) => {
    await ensureSkillsExist(db, skillIds);

    const result = await db.run(
      `INSERT INTO gigs (client_id, title, description, budget, deadline, status)
       VALUES (?, ?, ?, ?, ?, 'open')`,
      [req.user.id, title, description, budget, deadline]
    );

    const gigId = result.lastID;
    for (const skillId of skillIds) {
      await db.run('INSERT INTO gig_skills (gig_id, skill_id) VALUES (?, ?)', [
        gigId,
        skillId,
      ]);
    }

    return fetchGigWithDetails(db, gigId);
  });

  res.status(201).json({
    success: true,
    message: 'Gig created successfully',
    data: { gig },
  });
});

const updateGig = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');
  const updates = validateUpdateGigInput(req.body);

  const updatedGig = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT * FROM gigs WHERE id = ?', [gigId]);
    if (!existing) {
      throw new ApiError(404, 'Gig not found');
    }

    assertGigOwnership(existing, req.user);

    if (req.user.role !== 'admin' && existing.status !== 'open') {
      throw new ApiError(
        409,
        `Only open gigs can be edited (current status: ${existing.status})`
      );
    }

    const setClauses = [];
    const params = [];

    for (const column of ['title', 'description', 'budget', 'deadline']) {
      if (Object.prototype.hasOwnProperty.call(updates, column)) {
        setClauses.push(`${column} = ?`);
        params.push(updates[column]);
      }
    }

    if (setClauses.length > 0) {
      setClauses.push('updated_at = CURRENT_TIMESTAMP');
      await db.run(`UPDATE gigs SET ${setClauses.join(', ')} WHERE id = ?`, [
        ...params,
        gigId,
      ]);
    }

    if (Object.prototype.hasOwnProperty.call(updates, 'skillIds')) {
      await ensureSkillsExist(db, updates.skillIds);
      await db.run('DELETE FROM gig_skills WHERE gig_id = ?', [gigId]);
      for (const skillId of updates.skillIds) {
        await db.run('INSERT INTO gig_skills (gig_id, skill_id) VALUES (?, ?)', [
          gigId,
          skillId,
        ]);
      }
      if (setClauses.length === 0) {
        await db.run('UPDATE gigs SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
          gigId,
        ]);
      }
    }

    return fetchGigWithDetails(db, gigId);
  });

  res.status(200).json({
    success: true,
    message: 'Gig updated successfully',
    data: { gig: updatedGig },
  });
});

const cancelGig = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');

  const gig = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT * FROM gigs WHERE id = ?', [gigId]);
    if (!existing) {
      throw new ApiError(404, 'Gig not found');
    }

    assertGigOwnership(existing, req.user);

    if (existing.status !== 'open') {
      throw new ApiError(
        409,
        `Only open gigs can be cancelled (current status: ${existing.status})`
      );
    }

    await db.run(
      `UPDATE gigs
       SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [gigId]
    );

    // Reject any pending bids on the cancelled gig.
    await db.run(
      `UPDATE bids
       SET status = 'rejected', updated_at = CURRENT_TIMESTAMP
       WHERE gig_id = ? AND status = 'pending'`,
      [gigId]
    );

    return fetchGigWithDetails(db, gigId);
  });

  res.status(200).json({
    success: true,
    message: 'Gig cancelled successfully',
    data: { gig },
  });
});

const deleteGig = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');

  await runInTransaction(async (db) => {
    const existing = await db.get('SELECT id, client_id FROM gigs WHERE id = ?', [gigId]);
    if (!existing) {
      throw new ApiError(404, 'Gig not found');
    }

    assertGigOwnership(existing, req.user);

    const contract = await db.get('SELECT id FROM contracts WHERE gig_id = ?', [gigId]);
    if (contract) {
      throw new ApiError(
        409,
        'Cannot delete a gig that already has a contract'
      );
    }

    await db.run('DELETE FROM gigs WHERE id = ?', [gigId]);
  });

  res.status(200).json({
    success: true,
    message: 'Gig deleted successfully',
  });
});

// --- Gig Skill Requirements (gig_skills junction table) ---

const addGigSkills = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');
  const rawIds =
    req.body.skill_ids !== undefined
      ? req.body.skill_ids
      : req.body.skillIds !== undefined
        ? req.body.skillIds
        : req.body.skill_id !== undefined
          ? [req.body.skill_id]
          : req.body.skillId !== undefined
            ? [req.body.skillId]
            : undefined;

  const skillIds = validateSkillIds(rawIds);
  if (!skillIds || skillIds.length === 0) {
    throw new ApiError(400, 'Provide at least one skill ID in skill_ids');
  }

  const gig = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT id, client_id, status FROM gigs WHERE id = ?', [
      gigId,
    ]);
    if (!existing) {
      throw new ApiError(404, 'Gig not found');
    }
    assertGigOwnership(existing, req.user);
    if (req.user.role !== 'admin' && existing.status !== 'open') {
      throw new ApiError(409, 'Skills can only be modified on open gigs');
    }

    await ensureSkillsExist(db, skillIds);
    for (const skillId of skillIds) {
      await db.run(
        'INSERT OR IGNORE INTO gig_skills (gig_id, skill_id) VALUES (?, ?)',
        [gigId, skillId]
      );
    }
    await db.run('UPDATE gigs SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [gigId]);
    return fetchGigWithDetails(db, gigId);
  });

  res.status(200).json({
    success: true,
    message: 'Gig skills added successfully',
    data: { gig },
  });
});

const replaceGigSkills = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');
  const rawIds =
    req.body.skill_ids !== undefined ? req.body.skill_ids : req.body.skillIds;
  const skillIds = validateSkillIds(rawIds);
  if (skillIds === undefined) {
    throw new ApiError(400, 'skill_ids array is required');
  }

  const gig = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT id, client_id, status FROM gigs WHERE id = ?', [
      gigId,
    ]);
    if (!existing) {
      throw new ApiError(404, 'Gig not found');
    }
    assertGigOwnership(existing, req.user);
    if (req.user.role !== 'admin' && existing.status !== 'open') {
      throw new ApiError(409, 'Skills can only be modified on open gigs');
    }

    await ensureSkillsExist(db, skillIds);
    await db.run('DELETE FROM gig_skills WHERE gig_id = ?', [gigId]);
    for (const skillId of skillIds) {
      await db.run('INSERT INTO gig_skills (gig_id, skill_id) VALUES (?, ?)', [
        gigId,
        skillId,
      ]);
    }
    await db.run('UPDATE gigs SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [gigId]);
    return fetchGigWithDetails(db, gigId);
  });

  res.status(200).json({
    success: true,
    message: 'Gig skills replaced successfully',
    data: { gig },
  });
});

const removeGigSkill = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');
  const skillId = validatePositiveInteger(req.params.skillId, 'Skill ID');

  const gig = await runInTransaction(async (db) => {
    const existing = await db.get('SELECT id, client_id, status FROM gigs WHERE id = ?', [
      gigId,
    ]);
    if (!existing) {
      throw new ApiError(404, 'Gig not found');
    }
    assertGigOwnership(existing, req.user);
    if (req.user.role !== 'admin' && existing.status !== 'open') {
      throw new ApiError(409, 'Skills can only be modified on open gigs');
    }

    const result = await db.run(
      'DELETE FROM gig_skills WHERE gig_id = ? AND skill_id = ?',
      [gigId, skillId]
    );
    if (result.changes === 0) {
      throw new ApiError(404, 'Skill is not required by this gig');
    }

    await db.run('UPDATE gigs SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [gigId]);
    return fetchGigWithDetails(db, gigId);
  });

  res.status(200).json({
    success: true,
    message: 'Skill removed from gig',
    data: { gig },
  });
});

module.exports = {
  listGigs,
  getGigById,
  createGig,
  updateGig,
  cancelGig,
  deleteGig,
  addGigSkills,
  replaceGigSkills,
  removeGigSkill,
};
