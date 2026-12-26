const express = require('express');
const cors = require('cors');
const { env } = require('./config/env');
const { blockNoSqlInjection } = require('./middleware/sanitize.middleware');
const { notFoundHandler, errorHandler } = require('./middleware/error.middleware');

const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const skillRoutes = require('./routes/skill.routes');
const gigRoutes = require('./routes/gig.routes');
const bidRoutes = require('./routes/bid.routes');
const contractRoutes = require('./routes/contract.routes');
const milestoneRoutes = require('./routes/milestone.routes');
const reviewRoutes = require('./routes/review.routes');

const app = express();

// Core security & parsing middleware
app.disable('x-powered-by');
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(blockNoSqlInjection);

// Lightweight request logger (never logs bodies, passwords, or Authorization headers)
if (env.nodeEnv !== 'test') {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${Date.now() - start}ms`);
    });
    next();
  });
}

// Root welcome route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to LG-7 Freelance Gig Marketplace (Phase 2 - MongoDB & Mongoose)',
    health: '/api/v1/health',
  });
});

// API routes
app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/skills', skillRoutes);
app.use('/api/v1/gigs', gigRoutes);
app.use('/api/v1/bids', bidRoutes);
app.use('/api/v1/contracts', contractRoutes);
app.use('/api/v1/milestones', milestoneRoutes);
app.use('/api/v1/reviews', reviewRoutes);

// 404 and centralized error handler (must remain last)
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
