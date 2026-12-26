const { getDb, runInTransaction } = require('../config/database');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const {
  validateSkillName,
  validateSkillIds,
  validatePositiveInteger,
} = require('../utils/validation.util');

async function ensureSkillsExist(db, skillIds) {
  if (!skillIds || skillIds.length === 0) {
    return;
  }
  const placeholders = skillIds.map(() => '?').join(', ');
  const existing = await db.all(
    `SELECT id FROM skills WHERE id IN (${placeholders})`,
    skillIds
  );
  const existingIds = new Set(existing.map((row) => row.id));
  const missing = skillIds.filter((id) => !existingIds.has(id));
  if (missing.length > 0) {
    throw new ApiError(400, `Unknown skill ID(s): ${missing.join(', ')}`);
  }
}

async function getUserSkillsByUserId(db, userId) {
  return db.all(
    `SELECT s.id, s.name, s.created_at
     FROM skills s
     INNER JOIN user_skills us ON us.skill_id = s.id
     WHERE us.user_id = ?
     ORDER BY s.name ASC`,
    [userId]
  );
}

// --- Master Skills CRUD ---

const listSkills = asyncHandler(async (req, res) => {
  const db = getDb();
  const search =
    typeof req.query.search === 'string' && req.query.search.trim() !== ''
      ? req.query.search.trim()
      : null;

  let sql = `
    SELECT
      s.id,
      s.name,
      s.created_at,
      (SELECT COUNT(*) FROM user_skills us WHERE us.skill_id = s.id) AS freelancer_count,
      (SELECT COUNT(*) FROM gig_skills gs WHERE gs.skill_id = s.id) AS gig_count
    FROM skills s
  `;
  const params = [];

  if (search) {
    sql += ' WHERE s.name LIKE ?';
    params.push(`%${search}%`);
  }

  sql += ' ORDER BY s.name ASC';

  const skills = await db.all(sql, params);

  res.status(200).json({
    success: true,
    data: { skills },
  });
});

const getSkillById = asyncHandler(async (req, res) => {
  const skillId = validatePositiveInteger(req.params.id, 'Skill ID');
  const db = getDb();

  const skill = await db.get(
    `SELECT
       s.id,
       s.name,
       s.created_at,
       (SELECT COUNT(*) FROM user_skills us WHERE us.skill_id = s.id) AS freelancer_count,
       (SELECT COUNT(*) FROM gig_skills gs WHERE gs.skill_id = s.id) AS gig_count
     FROM skills s
     WHERE s.id = ?`,
    [skillId]
  );

  if (!skill) {
    throw new ApiError(404, 'Skill not found');
  }

  res.status(200).json({
    success: true,
    data: { skill },
  });
});

const createSkill = asyncHandler(async (req, res) => {
  const name = validateSkillName(req.body.name);
  const db = getDb();

  const existing = await db.get('SELECT id FROM skills WHERE name = ?', [name]);
  if (existing) {
    throw new ApiError(409, 'A skill with this name already exists');
  }

  const result = await db.run('INSERT INTO skills (name) VALUES (?)', [name]);
  const skill = await db.get(
    'SELECT id, name, created_at FROM skills WHERE id = ?',
    [result.lastID]
  );

  res.status(201).json({
    success: true,
    message: 'Skill created successfully',
    data: { skill },
  });
});

const updateSkill = asyncHandler(async (req, res) => {
  const skillId = validatePositiveInteger(req.params.id, 'Skill ID');
  const name = validateSkillName(req.body.name);
  const db = getDb();

  const current = await db.get('SELECT id, name FROM skills WHERE id = ?', [skillId]);
  if (!current) {
    throw new ApiError(404, 'Skill not found');
  }

  const duplicate = await db.get(
    'SELECT id FROM skills WHERE name = ? AND id <> ?',
    [name, skillId]
  );
  if (duplicate) {
    throw new ApiError(409, 'Another skill with this name already exists');
  }

  await db.run('UPDATE skills SET name = ? WHERE id = ?', [name, skillId]);
  const skill = await db.get(
    'SELECT id, name, created_at FROM skills WHERE id = ?',
    [skillId]
  );

  res.status(200).json({
    success: true,
    message: 'Skill updated successfully',
    data: { skill },
  });
});

const deleteSkill = asyncHandler(async (req, res) => {
  const skillId = validatePositiveInteger(req.params.id, 'Skill ID');
  const db = getDb();

  const result = await db.run('DELETE FROM skills WHERE id = ?', [skillId]);
  if (result.changes === 0) {
    throw new ApiError(404, 'Skill not found');
  }

  res.status(200).json({
    success: true,
    message: 'Skill deleted successfully',
  });
});

// --- Freelancer User Skills (user_skills junction table) ---

const getMySkills = asyncHandler(async (req, res) => {
  const db = getDb();
  const skills = await getUserSkillsByUserId(db, req.user.id);

  res.status(200).json({
    success: true,
    data: { skills },
  });
});

const addMySkills = asyncHandler(async (req, res) => {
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

  const skills = await runInTransaction(async (db) => {
    await ensureSkillsExist(db, skillIds);
    for (const skillId of skillIds) {
      await db.run(
        'INSERT OR IGNORE INTO user_skills (user_id, skill_id) VALUES (?, ?)',
        [req.user.id, skillId]
      );
    }
    return getUserSkillsByUserId(db, req.user.id);
  });

  res.status(200).json({
    success: true,
    message: 'Freelancer skills updated successfully',
    data: { skills },
  });
});

const replaceMySkills = asyncHandler(async (req, res) => {
  const rawIds =
    req.body.skill_ids !== undefined ? req.body.skill_ids : req.body.skillIds;
  const skillIds = validateSkillIds(rawIds);
  if (skillIds === undefined) {
    throw new ApiError(400, 'skill_ids array is required');
  }

  const skills = await runInTransaction(async (db) => {
    await ensureSkillsExist(db, skillIds);
    await db.run('DELETE FROM user_skills WHERE user_id = ?', [req.user.id]);
    for (const skillId of skillIds) {
      await db.run(
        'INSERT INTO user_skills (user_id, skill_id) VALUES (?, ?)',
        [req.user.id, skillId]
      );
    }
    return getUserSkillsByUserId(db, req.user.id);
  });

  res.status(200).json({
    success: true,
    message: 'Freelancer skills replaced successfully',
    data: { skills },
  });
});

const removeMySkill = asyncHandler(async (req, res) => {
  const skillId = validatePositiveInteger(req.params.skillId, 'Skill ID');
  const db = getDb();

  const result = await db.run(
    'DELETE FROM user_skills WHERE user_id = ? AND skill_id = ?',
    [req.user.id, skillId]
  );

  if (result.changes === 0) {
    throw new ApiError(404, 'Skill is not assigned to your profile');
  }

  const skills = await getUserSkillsByUserId(db, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Skill removed from your profile',
    data: { skills },
  });
});

module.exports = {
  ensureSkillsExist,
  listSkills,
  getSkillById,
  createSkill,
  updateSkill,
  deleteSkill,
  getMySkills,
  addMySkills,
  replaceMySkills,
  removeMySkill,
};
