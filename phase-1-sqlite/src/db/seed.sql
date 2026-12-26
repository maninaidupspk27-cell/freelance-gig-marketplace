-- LG-7 Freelance Gig Marketplace - Safe Sample Seed Data (Phase 1 SQLite)
-- Safe to run multiple times (uses INSERT OR IGNORE).
-- Note: password hashes below are randomized placeholders (no plaintext passwords stored).
-- To set a local demo login password, set SEED_DEMO_PASSWORD in your local .env and run: npm run seed

-- 1. Sample Users
INSERT OR IGNORE INTO users (id, name, email, password_hash, role, bio, hourly_rate) VALUES
  (1, 'LG7 Admin', 'admin@lg7.local', '$2b$10$LwGJBjs0FJhetJCXO3TfyOAcOq.jmPIebodS.CnZ9VF47x443E4XO', 'admin', 'Platform administrator', 0),
  (2, 'Ananya Client', 'ananya.client@lg7.local', '$2b$10$9HbziD5.PuIbSHK0Uw4RVOd7UrB9wKjXIkNBOFgbjuM35JFQaxHJa', 'client', 'Startup founder looking for backend developers', 0),
  (3, 'Rahul Client', 'rahul.client@lg7.local', '$2b$10$gSd.VIjYqCq9IXw68FEEcurowZBXDVqrnmWcfGwUApfoWeky1cNhy', 'client', 'Product manager hiring UI and Node.js freelancers', 0),
  (4, 'Priya Freelancer', 'priya.dev@lg7.local', '$2b$10$wXm7JCyEeUOde7VNIVn0Z.XB9R1cynIpCe9ScGBCU/shVzI2sY.CC', 'freelancer', 'Node.js, Express, and SQLite API specialist', 35),
  (5, 'Karthik Freelancer', 'karthik.dev@lg7.local', '$2b$10$igqQ3Jfrk.FVoUBtF80M6u1EWhHoicWFY.QcOQtmV1whUWMYXTNKG', 'freelancer', 'Full-stack developer focused on React and MongoDB', 40);

-- 2. Sample Skills
INSERT OR IGNORE INTO skills (id, name) VALUES
  (1, 'Node.js'),
  (2, 'Express.js'),
  (3, 'SQLite'),
  (4, 'MongoDB'),
  (5, 'React'),
  (6, 'REST API');

-- 3. Sample User Skills (Junction Table)
INSERT OR IGNORE INTO user_skills (user_id, skill_id) VALUES
  (4, 1),
  (4, 2),
  (4, 3),
  (4, 6),
  (5, 1),
  (5, 4),
  (5, 5);

-- 4. Sample Gigs
INSERT OR IGNORE INTO gigs (id, client_id, title, description, budget, deadline, status) VALUES
  (1, 2, 'Build Student Attendance REST API', 'Need a clean Node.js and SQLite REST API with JWT authentication and CSV reports.', 800, '2027-01-20', 'completed'),
  (2, 2, 'Design Freelance Dashboard Backend', 'Build Express routes for contracts, milestones, and file uploads with tests.', 1200, '2027-02-15', 'in_progress'),
  (3, 3, 'Create Portfolio Website API', 'Simple REST API for projects, skills, and contact messages with validation.', 500, '2027-02-28', 'open');

-- 5. Sample Gig Skills (Junction Table)
INSERT OR IGNORE INTO gig_skills (gig_id, skill_id) VALUES
  (1, 1),
  (1, 2),
  (1, 3),
  (1, 6),
  (2, 1),
  (2, 2),
  (2, 6),
  (3, 1),
  (3, 4),
  (3, 5);

-- 6. Sample Bids
INSERT OR IGNORE INTO bids (id, gig_id, freelancer_id, amount, delivery_days, proposal, status) VALUES
  (1, 1, 4, 750, 10, 'I can build the attendance API with SQLite, JWT auth, and tested CSV export.', 'accepted'),
  (2, 1, 5, 820, 12, 'Happy to deliver a documented REST API with clean error handling.', 'rejected'),
  (3, 2, 4, 1150, 14, 'Experienced in Express transactions, milestones, and fs.promises file handling.', 'accepted'),
  (4, 3, 5, 480, 7, 'I can build and test the portfolio backend quickly using clean modules.', 'pending');

-- 7. Sample Contracts
INSERT OR IGNORE INTO contracts (id, gig_id, bid_id, client_id, freelancer_id, agreed_amount, status, started_at, completed_at) VALUES
  (1, 1, 1, 2, 4, 750, 'completed', '2026-11-01 10:00:00', '2026-11-18 16:30:00'),
  (2, 2, 3, 2, 4, 1150, 'active', '2026-12-01 09:00:00', NULL);

-- 8. Sample Milestones
INSERT OR IGNORE INTO milestones (id, contract_id, title, description, amount, due_date, status, submitted_at, approved_at) VALUES
  (1, 1, 'Database & Auth Setup', 'SQLite schema, JWT auth, and role checks', 350, '2026-11-08', 'approved', '2026-11-07 14:00:00', '2026-11-08 11:00:00'),
  (2, 1, 'Attendance & CSV Export', 'CRUD endpoints and monthly CSV stream report', 400, '2026-11-18', 'approved', '2026-11-17 15:00:00', '2026-11-18 16:30:00'),
  (3, 2, 'Contracts Module', 'Contract creation and status management', 600, '2026-12-12', 'approved', '2026-12-10 13:00:00', '2026-12-11 10:30:00'),
  (4, 2, 'Milestones & File Uploads', 'Deliverable uploads and approval flow', 550, '2026-12-28', 'pending', NULL, NULL);

-- 9. Sample Reviews (for completed contract #1)
INSERT OR IGNORE INTO reviews (id, contract_id, reviewer_id, reviewee_id, rating, comment) VALUES
  (1, 1, 2, 4, 5, 'Clean code, clear communication, and delivered ahead of schedule.'),
  (2, 1, 4, 2, 5, 'Great client with clear requirements and quick approvals.');
