const { getDb } = require('../config/database');
const asyncHandler = require('../utils/asyncHandler.util');
const { streamRowsAsCsv } = require('../utils/csvStream.util');
const {
  validatePositiveInteger,
  validateYearQuery,
  validateYearMonthQuery,
} = require('../utils/validation.util');

const EARNINGS_CSV_COLUMNS = [
  { header: 'Period', key: 'period' },
  { header: 'Milestone ID', key: 'milestone_id' },
  { header: 'Milestone Title', key: 'milestone_title' },
  { header: 'Contract ID', key: 'contract_id' },
  { header: 'Gig Title', key: 'gig_title' },
  { header: 'Freelancer Name', key: 'freelancer_name' },
  { header: 'Client Name', key: 'client_name' },
  { header: 'Amount', key: 'amount' },
  { header: 'Approved At', key: 'approved_at' },
];

const PROJECTS_CSV_COLUMNS = [
  { header: 'Contract ID', key: 'contract_id' },
  { header: 'Gig ID', key: 'gig_id' },
  { header: 'Gig Title', key: 'gig_title' },
  { header: 'Client Name', key: 'client_name' },
  { header: 'Freelancer Name', key: 'freelancer_name' },
  { header: 'Contract Status', key: 'status' },
  { header: 'Agreed Amount', key: 'agreed_amount' },
  { header: 'Approved Amount', key: 'approved_amount' },
  { header: 'Started At', key: 'started_at' },
  { header: 'Completed At', key: 'completed_at' },
];

const ADMIN_TOP_FREELANCERS_CSV_COLUMNS = [
  { header: 'Period', key: 'period' },
  { header: 'Freelancer ID', key: 'freelancer_id' },
  { header: 'Freelancer Name', key: 'freelancer_name' },
  { header: 'Approved Milestones', key: 'approved_milestones' },
  { header: 'Total Earned', key: 'total_earned' },
];

function roundCurrency(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

// GET /api/v1/reports/earnings/monthly?year=YYYY&month=MM&format=json|csv
const getMonthlyEarningsReport = asyncHandler(async (req, res) => {
  const { year, month, period, format } = validateYearMonthQuery(req.query);
  const db = getDb();

  const conditions = [
    `m.status = 'approved'`,
    `m.approved_at IS NOT NULL`,
    `strftime('%Y-%m', m.approved_at) = ?`,
  ];
  const params = [period];

  if (req.user.role === 'freelancer') {
    conditions.push('ct.freelancer_id = ?');
    params.push(req.user.id);
  } else if (req.query.freelancerId !== undefined && req.query.freelancerId !== '') {
    const freelancerId = validatePositiveInteger(req.query.freelancerId, 'freelancerId');
    conditions.push('ct.freelancer_id = ?');
    params.push(freelancerId);
  }

  const rows = await db.all(
    `SELECT
       ? AS period,
       m.id AS milestone_id,
       m.title AS milestone_title,
       ct.id AS contract_id,
       g.title AS gig_title,
       f.id AS freelancer_id,
       f.name AS freelancer_name,
       c.id AS client_id,
       c.name AS client_name,
       m.amount,
       m.approved_at
     FROM milestones m
     INNER JOIN contracts ct ON ct.id = m.contract_id
     INNER JOIN gigs g ON g.id = ct.gig_id
     INNER JOIN users f ON f.id = ct.freelancer_id
     INNER JOIN users c ON c.id = ct.client_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY m.approved_at ASC, m.id ASC`,
    [period, ...params]
  );

  if (format === 'csv') {
    streamRowsAsCsv(
      res,
      `monthly-earnings-${period}.csv`,
      EARNINGS_CSV_COLUMNS,
      rows
    );
    return;
  }

  const totalEarnings = roundCurrency(rows.reduce((sum, r) => sum + Number(r.amount), 0));
  const contractCount = new Set(rows.map((r) => r.contract_id)).size;

  res.status(200).json({
    success: true,
    data: {
      period,
      year,
      month,
      summary: {
        total_earnings: totalEarnings,
        approved_milestones: rows.length,
        contracts_count: contractCount,
      },
      rows,
    },
  });
});

// GET /api/v1/reports/earnings/summary?year=YYYY
const getYearlyEarningsSummary = asyncHandler(async (req, res) => {
  const year = validateYearQuery(req.query.year);
  const yearPrefix = String(year);
  const db = getDb();

  const conditions = [
    `m.status = 'approved'`,
    `m.approved_at IS NOT NULL`,
    `strftime('%Y', m.approved_at) = ?`,
  ];
  const params = [yearPrefix];

  if (req.user.role === 'freelancer') {
    conditions.push('ct.freelancer_id = ?');
    params.push(req.user.id);
  } else if (req.query.freelancerId !== undefined && req.query.freelancerId !== '') {
    const freelancerId = validatePositiveInteger(req.query.freelancerId, 'freelancerId');
    conditions.push('ct.freelancer_id = ?');
    params.push(freelancerId);
  }

  const monthly = await db.all(
    `SELECT
       strftime('%Y-%m', m.approved_at) AS period,
       CAST(strftime('%m', m.approved_at) AS INTEGER) AS month,
       COUNT(*) AS approved_milestones,
       ROUND(SUM(m.amount), 2) AS total_earnings
     FROM milestones m
     INNER JOIN contracts ct ON ct.id = m.contract_id
     WHERE ${conditions.join(' AND ')}
     GROUP BY strftime('%Y-%m', m.approved_at)
     ORDER BY period ASC`,
    params
  );

  const totalYearlyEarnings = roundCurrency(
    monthly.reduce((sum, item) => sum + Number(item.total_earnings), 0)
  );
  const totalMilestones = monthly.reduce(
    (sum, item) => sum + Number(item.approved_milestones),
    0
  );

  res.status(200).json({
    success: true,
    data: {
      year,
      summary: {
        total_earnings: totalYearlyEarnings,
        approved_milestones: totalMilestones,
      },
      monthly,
    },
  });
});

// GET /api/v1/reports/projects/monthly?year=YYYY&month=MM&format=json|csv
const getMonthlyProjectsReport = asyncHandler(async (req, res) => {
  const { year, month, period, format } = validateYearMonthQuery(req.query);
  const db = getDb();

  const conditions = [
    `(strftime('%Y-%m', ct.started_at) = ? OR (ct.completed_at IS NOT NULL AND strftime('%Y-%m', ct.completed_at) = ?))`,
  ];
  const params = [period, period];

  if (req.user.role === 'client') {
    conditions.push('ct.client_id = ?');
    params.push(req.user.id);
  } else if (req.user.role === 'freelancer') {
    conditions.push('ct.freelancer_id = ?');
    params.push(req.user.id);
  }

  const rows = await db.all(
    `SELECT
       ct.id AS contract_id,
       ct.gig_id,
       g.title AS gig_title,
       ct.client_id,
       c.name AS client_name,
       ct.freelancer_id,
       f.name AS freelancer_name,
       ct.status,
       ct.agreed_amount,
       COALESCE((
         SELECT ROUND(SUM(m.amount), 2)
         FROM milestones m
         WHERE m.contract_id = ct.id AND m.status = 'approved'
       ), 0) AS approved_amount,
       ct.started_at,
       ct.completed_at
     FROM contracts ct
     INNER JOIN gigs g ON g.id = ct.gig_id
     INNER JOIN users c ON c.id = ct.client_id
     INNER JOIN users f ON f.id = ct.freelancer_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY ct.started_at ASC, ct.id ASC`,
    params
  );

  if (format === 'csv') {
    streamRowsAsCsv(
      res,
      `monthly-projects-${period}.csv`,
      PROJECTS_CSV_COLUMNS,
      rows
    );
    return;
  }

  const summary = {
    total_contracts: rows.length,
    active_contracts: rows.filter((r) => r.status === 'active').length,
    completed_contracts: rows.filter((r) => r.status === 'completed').length,
    cancelled_contracts: rows.filter((r) => r.status === 'cancelled').length,
    total_agreed_amount: roundCurrency(
      rows.reduce((sum, r) => sum + Number(r.agreed_amount), 0)
    ),
    total_approved_amount: roundCurrency(
      rows.reduce((sum, r) => sum + Number(r.approved_amount), 0)
    ),
  };

  res.status(200).json({
    success: true,
    data: {
      period,
      year,
      month,
      summary,
      rows,
    },
  });
});

// GET /api/v1/reports/admin/overview?year=YYYY&month=MM&format=json|csv
const getAdminMonthlyOverview = asyncHandler(async (req, res) => {
  const { year, month, period, format } = validateYearMonthQuery(req.query);
  const db = getDb();

  const [usersRow, gigsRow, bidsRow, contractsRow, payoutsRow, topFreelancers] =
    await Promise.all([
      db.get(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN role = 'client' THEN 1 ELSE 0 END), 0) AS clients,
           COALESCE(SUM(CASE WHEN role = 'freelancer' THEN 1 ELSE 0 END), 0) AS freelancers,
           COALESCE(SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END), 0) AS admins
         FROM users
         WHERE strftime('%Y-%m', created_at) = ?`,
        [period]
      ),
      db.get(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END), 0) AS open,
           COALESCE(SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress,
           COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed,
           COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled
         FROM gigs
         WHERE strftime('%Y-%m', created_at) = ?`,
        [period]
      ),
      db.get(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
           COALESCE(SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END), 0) AS accepted,
           COALESCE(SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END), 0) AS rejected,
           COALESCE(SUM(CASE WHEN status = 'withdrawn' THEN 1 ELSE 0 END), 0) AS withdrawn
         FROM bids
         WHERE strftime('%Y-%m', created_at) = ?`,
        [period]
      ),
      db.get(
        `SELECT
           COALESCE(SUM(CASE WHEN strftime('%Y-%m', started_at) = ? THEN 1 ELSE 0 END), 0) AS started,
           COALESCE(SUM(CASE WHEN completed_at IS NOT NULL AND strftime('%Y-%m', completed_at) = ? THEN 1 ELSE 0 END), 0) AS completed
         FROM contracts`,
        [period, period]
      ),
      db.get(
        `SELECT
           COUNT(*) AS approved_milestones,
           COALESCE(ROUND(SUM(amount), 2), 0) AS total_payout
         FROM milestones
         WHERE status = 'approved'
           AND approved_at IS NOT NULL
           AND strftime('%Y-%m', approved_at) = ?`,
        [period]
      ),
      db.all(
        `SELECT
           ? AS period,
           f.id AS freelancer_id,
           f.name AS freelancer_name,
           COUNT(*) AS approved_milestones,
           ROUND(SUM(m.amount), 2) AS total_earned
         FROM milestones m
         INNER JOIN contracts ct ON ct.id = m.contract_id
         INNER JOIN users f ON f.id = ct.freelancer_id
         WHERE m.status = 'approved'
           AND m.approved_at IS NOT NULL
           AND strftime('%Y-%m', m.approved_at) = ?
         GROUP BY f.id, f.name
         ORDER BY total_earned DESC, f.id ASC
         LIMIT 10`,
        [period, period]
      ),
    ]);

  if (format === 'csv') {
    streamRowsAsCsv(
      res,
      `admin-top-freelancers-${period}.csv`,
      ADMIN_TOP_FREELANCERS_CSV_COLUMNS,
      topFreelancers
    );
    return;
  }

  res.status(200).json({
    success: true,
    data: {
      period,
      year,
      month,
      new_users: usersRow,
      gigs_created: gigsRow,
      bids_submitted: bidsRow,
      contracts: contractsRow,
      payouts: payoutsRow,
      top_freelancers: topFreelancers,
    },
  });
});

module.exports = {
  getMonthlyEarningsReport,
  getYearlyEarningsSummary,
  getMonthlyProjectsReport,
  getAdminMonthlyOverview,
};
