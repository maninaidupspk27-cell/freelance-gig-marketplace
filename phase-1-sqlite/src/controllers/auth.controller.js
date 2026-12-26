const { getDb } = require('../config/database');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { hashPassword, comparePassword } = require('../utils/password.util');
const { signToken } = require('../utils/jwt.util');
const { validateRegisterInput, validateLoginInput } = require('../utils/validation.util');

const PUBLIC_USER_COLUMNS =
  'id, name, email, role, bio, hourly_rate, avatar_path, is_active, created_at, updated_at';

const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, bio, hourlyRate } = validateRegisterInput(req.body);
  const db = getDb();

  const existing = await db.get('SELECT id FROM users WHERE email = ?', [email]);
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);

  const result = await db.run(
    `INSERT INTO users (name, email, password_hash, role, bio, hourly_rate)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [name, email, passwordHash, role, bio, hourlyRate]
  );

  const user = await db.get(`SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE id = ?`, [
    result.lastID,
  ]);
  const token = signToken({ id: user.id, role: user.role });

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: { token, user },
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = validateLoginInput(req.body);
  const db = getDb();

  const userRecord = await db.get(
    `SELECT ${PUBLIC_USER_COLUMNS}, password_hash FROM users WHERE email = ?`,
    [email]
  );

  if (!userRecord) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const isPasswordValid = await comparePassword(password, userRecord.password_hash);
  if (!isPasswordValid) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (userRecord.is_active !== 1) {
    throw new ApiError(403, 'This account has been deactivated');
  }

  // Never include password_hash in the response or token.
  const { password_hash: _removed, ...user } = userRecord;
  const token = signToken({ id: user.id, role: user.role });

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: { token, user },
  });
});

const getMe = asyncHandler(async (req, res) => {
  const db = getDb();
  const skills = await db.all(
    `SELECT s.id, s.name
     FROM skills s
     INNER JOIN user_skills us ON us.skill_id = s.id
     WHERE us.user_id = ?
     ORDER BY s.name ASC`,
    [req.user.id]
  );

  res.status(200).json({
    success: true,
    data: {
      user: {
        ...req.user,
        skills,
      },
    },
  });
});

const getAdminStatus = asyncHandler(async (req, res) => {
  const db = getDb();
  const counts = await db.get(`
    SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM gigs) AS gigs,
      (SELECT COUNT(*) FROM bids) AS bids,
      (SELECT COUNT(*) FROM contracts) AS contracts,
      (SELECT COUNT(*) FROM milestones) AS milestones,
      (SELECT COUNT(*) FROM reviews) AS reviews
  `);

  res.status(200).json({
    success: true,
    message: 'Admin access verified',
    data: {
      adminId: req.user.id,
      counts,
    },
  });
});

module.exports = {
  register,
  login,
  getMe,
  getAdminStatus,
};
