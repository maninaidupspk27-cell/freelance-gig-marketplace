const express = require('express');
const { env } = require('../config/env');
const { isDbConnected } = require('../config/db');

const router = express.Router();

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'LG-7 Freelance Gig Marketplace API (Phase 2 - MongoDB) is running',
    data: {
      phase: 'phase-2-mongodb',
      modules: [8, 9, 10],
      environment: env.nodeEnv,
      database: isDbConnected() ? 'connected' : 'disconnected',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

module.exports = router;
