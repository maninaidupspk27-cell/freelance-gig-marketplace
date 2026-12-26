const crypto = require('crypto');
const { connectDb, closeDb } = require('../config/db');
const { hashPassword } = require('../utils/password.util');
const User = require('../models/User.model');
const Skill = require('../models/Skill.model');
const Gig = require('../models/Gig.model');
const Bid = require('../models/Bid.model');
const Contract = require('../models/Contract.model');
const Milestone = require('../models/Milestone.model');
const Review = require('../models/Review.model');

async function seedDatabase({ demoPassword = process.env.SEED_DEMO_PASSWORD } = {}) {
  const passwordPlain =
    demoPassword && demoPassword.trim().length >= 8
      ? demoPassword.trim()
      : crypto.randomBytes(24).toString('hex');
  const defaultHash = await hashPassword(passwordPlain);

  // 1. Skills (idempotent)
  const skillNames = ['Node.js', 'Express.js', 'MongoDB', 'Mongoose', 'React', 'REST API'];
  const skillMap = {};
  for (const name of skillNames) {
    const doc = await Skill.findOneAndUpdate(
      { nameNormalized: name.toLowerCase() },
      { $setOnInsert: { name, nameNormalized: name.toLowerCase() } },
      { upsert: true, returnDocument: 'after' }
    );
    skillMap[name] = doc;
  }

  // 2. Users (idempotent; randomized bcrypt hash unless SEED_DEMO_PASSWORD is provided)
  const userSpecs = [
    { name: 'LG7 Admin', email: 'admin@lg7.local', role: 'admin', bio: 'Platform administrator', hourlyRate: 0, skills: [] },
    { name: 'Ananya Client', email: 'ananya.client@lg7.local', role: 'client', bio: 'Startup founder hiring Node.js devs', hourlyRate: 0, skills: [] },
    { name: 'Rahul Client', email: 'rahul.client@lg7.local', role: 'client', bio: 'Product manager hiring full-stack freelancers', hourlyRate: 0, skills: [] },
    {
      name: 'Priya Freelancer',
      email: 'priya.dev@lg7.local',
      role: 'freelancer',
      bio: 'MongoDB, Mongoose, and Express API specialist',
      hourlyRate: 35,
      skills: [skillMap['Node.js']._id, skillMap['Express.js']._id, skillMap['MongoDB']._id, skillMap['Mongoose']._id],
    },
    {
      name: 'Karthik Freelancer',
      email: 'karthik.dev@lg7.local',
      role: 'freelancer',
      bio: 'Full-stack React and REST API developer',
      hourlyRate: 42,
      skills: [skillMap['Node.js']._id, skillMap['React']._id, skillMap['REST API']._id],
    },
  ];

  const userMap = {};
  for (const spec of userSpecs) {
    let user = await User.findOne({ email: spec.email });
    if (!user) {
      user = await User.create({
        ...spec,
        passwordHash: defaultHash,
      });
    } else if (demoPassword && demoPassword.trim().length >= 8) {
      user.passwordHash = defaultHash;
      await user.save();
    }
    userMap[spec.email] = user;
  }

  // 3. Seed Gigs/Bids/Contracts/Milestones/Reviews only if collection is empty
  if ((await Gig.countDocuments()) === 0) {
    const gig1 = await Gig.create({
      client: userMap['ananya.client@lg7.local']._id,
      title: 'Build Attendance MongoDB API',
      description: 'Need a REST API built with Express, Mongoose, JWT auth, and pagination.',
      budget: 800,
      deadline: new Date('2027-01-25'),
      status: 'completed',
      skills: [skillMap['Node.js']._id, skillMap['MongoDB']._id, skillMap['Mongoose']._id],
    });

    const gig2 = await Gig.create({
      client: userMap['ananya.client@lg7.local']._id,
      title: 'Design Freelance Marketplace Backend',
      description: 'Implement contracts, milestones, reviews, and populate queries.',
      budget: 1200,
      deadline: new Date('2027-02-20'),
      status: 'in_progress',
      skills: [skillMap['Node.js']._id, skillMap['Express.js']._id, skillMap['REST API']._id],
    });

    await Gig.create({
      client: userMap['rahul.client@lg7.local']._id,
      title: 'Create Portfolio Website API',
      description: 'Simple CRUD API for projects, skills, and inquiries with search and sorting.',
      budget: 500,
      deadline: new Date('2027-03-01'),
      status: 'open',
      skills: [skillMap['Node.js']._id, skillMap['React']._id, skillMap['MongoDB']._id],
    });

    const bid1 = await Bid.create({
      gig: gig1._id,
      freelancer: userMap['priya.dev@lg7.local']._id,
      amount: 750,
      deliveryDays: 10,
      proposal: 'Experienced with Mongoose schemas, populate, and pagination.',
      status: 'accepted',
    });

    await Bid.create({
      gig: gig1._id,
      freelancer: userMap['karthik.dev@lg7.local']._id,
      amount: 820,
      deliveryDays: 12,
      proposal: 'Can deliver a clean REST API with Postman tests.',
      status: 'rejected',
    });

    const bid3 = await Bid.create({
      gig: gig2._id,
      freelancer: userMap['priya.dev@lg7.local']._id,
      amount: 1150,
      deliveryDays: 14,
      proposal: 'Ready to deliver complete CRUD and review workflows.',
      status: 'accepted',
    });

    const contract1 = await Contract.create({
      gig: gig1._id,
      bid: bid1._id,
      client: userMap['ananya.client@lg7.local']._id,
      freelancer: userMap['priya.dev@lg7.local']._id,
      agreedAmount: 750,
      status: 'completed',
      startedAt: new Date('2026-11-01'),
      completedAt: new Date('2026-11-18'),
    });

    const contract2 = await Contract.create({
      gig: gig2._id,
      bid: bid3._id,
      client: userMap['ananya.client@lg7.local']._id,
      freelancer: userMap['priya.dev@lg7.local']._id,
      agreedAmount: 1150,
      status: 'active',
      startedAt: new Date('2026-12-01'),
    });

    await Milestone.insertMany([
      {
        contract: contract1._id,
        title: 'Schemas & Auth',
        description: 'Mongoose models, JWT, and RBAC',
        amount: 350,
        status: 'approved',
        submittedAt: new Date('2026-11-07'),
        approvedAt: new Date('2026-11-08'),
      },
      {
        contract: contract1._id,
        title: 'CRUD & Pagination',
        description: 'REST routes with populate and query filters',
        amount: 400,
        status: 'approved',
        submittedAt: new Date('2026-11-17'),
        approvedAt: new Date('2026-11-18'),
      },
      {
        contract: contract2._id,
        title: 'Contracts Module',
        description: 'Safe bid acceptance and status transitions',
        amount: 600,
        status: 'approved',
        submittedAt: new Date('2026-12-10'),
        approvedAt: new Date('2026-12-11'),
      },
      {
        contract: contract2._id,
        title: 'Reviews & Postman',
        description: 'Ratings API and automated test suite',
        amount: 550,
        status: 'pending',
      },
    ]);

    await Review.insertMany([
      {
        contract: contract1._id,
        reviewer: userMap['ananya.client@lg7.local']._id,
        reviewee: userMap['priya.dev@lg7.local']._id,
        rating: 5,
        comment: 'Excellent MongoDB API architecture and clear documentation.',
      },
      {
        contract: contract1._id,
        reviewer: userMap['priya.dev@lg7.local']._id,
        reviewee: userMap['ananya.client@lg7.local']._id,
        rating: 5,
        comment: 'Smooth collaboration and fast milestone feedback.',
      },
    ]);
  }

  return { users: userMap, skills: skillMap };
}

async function runSeedCli() {
  try {
    await connectDb();
    await seedDatabase();
    console.log('Phase 2 MongoDB seed completed successfully.');
  } finally {
    await closeDb();
  }
}

if (require.main === module) {
  runSeedCli().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
}

module.exports = { seedDatabase };
