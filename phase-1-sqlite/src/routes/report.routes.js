const express = require('express');
const {
  getMonthlyEarningsReport,
  getYearlyEarningsSummary,
  getMonthlyProjectsReport,
  getAdminMonthlyOverview,
} = require('../controllers/report.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

const router = express.Router();

router.use(authenticate);

// Earnings reports (freelancer sees own; admin sees all or filters by freelancerId)
router.get('/earnings/monthly', authorize('freelancer', 'admin'), getMonthlyEarningsReport);
router.get('/earnings/summary', authorize('freelancer', 'admin'), getYearlyEarningsSummary);

// Monthly project & contract report (client/freelancer see own; admin sees all)
router.get('/projects/monthly', authorize('client', 'freelancer', 'admin'), getMonthlyProjectsReport);

// Admin platform overview report
router.get('/admin/overview', authorize('admin'), getAdminMonthlyOverview);

module.exports = router;
