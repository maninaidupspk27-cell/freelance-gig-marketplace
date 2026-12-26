const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

const express = require('express');
const app = require('../src/app');
const { connectDb, getDb, runInTransaction, closeDb } = require('../src/config/database');
const { seedDatabase } = require('../src/db/seed');
const { authenticate } = require('../src/middleware/auth.middleware');
const { authorize } = require('../src/middleware/role.middleware');
const { errorHandler } = require('../src/middleware/error.middleware');

let server;
let baseUrl;
let rbacServer;
let rbacBaseUrl;

let clientToken;
let freelancerToken;
let adminToken;

test.before(async () => {
  const db = await connectDb(':memory:');
  await seedDatabase(db);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  // Mount a small isolated app to test all three role checks directly.
  const rbacApp = express();
  rbacApp.get('/client-only', authenticate, authorize('client'), (req, res) => {
    res.json({ success: true, role: req.user.role });
  });
  rbacApp.get('/freelancer-only', authenticate, authorize('freelancer'), (req, res) => {
    res.json({ success: true, role: req.user.role });
  });
  rbacApp.get('/admin-only', authenticate, authorize('admin'), (req, res) => {
    res.json({ success: true, role: req.user.role });
  });
  rbacApp.use(errorHandler);

  rbacServer = http.createServer(rbacApp);
  await new Promise((resolve) => rbacServer.listen(0, '127.0.0.1', resolve));
  rbacBaseUrl = `http://127.0.0.1:${rbacServer.address().port}`;

  // Sign an admin token for the seeded admin account (id=1).
  adminToken = jwt.sign({ id: 1, role: 'admin' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => rbacServer.close(resolve));
  await closeDb();
});

test('SQLite schema creates all 9 tables', async () => {
  const db = getDb();
  const rows = await db.all(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC`
  );
  const tableNames = rows.map((r) => r.name);

  assert.deepEqual(tableNames, [
    'bids',
    'contracts',
    'gig_skills',
    'gigs',
    'milestones',
    'reviews',
    'skills',
    'user_skills',
    'users',
  ]);
});

test('SQLite foreign key enforcement is enabled and blocks orphan records', async () => {
  const db = getDb();
  const pragma = await db.get('PRAGMA foreign_keys;');
  assert.equal(pragma.foreign_keys, 1);

  await assert.rejects(
    db.run(
      `INSERT INTO gigs (client_id, title, description, budget) VALUES (?, ?, ?, ?)`,
      [99999, 'Invalid Gig', 'Should fail due to missing client_id FK', 500]
    ),
    /FOREIGN KEY constraint failed/
  );
});

test('Contracts table prevents duplicate contracts for the same gig', async () => {
  const db = getDb();
  // Seeded gig #1 already has contract #1.
  await assert.rejects(
    db.run(
      `INSERT INTO contracts (gig_id, bid_id, client_id, freelancer_id, agreed_amount)
       VALUES (?, ?, ?, ?, ?)`,
      [1, 2, 2, 5, 820]
    ),
    /UNIQUE constraint failed/
  );
});

test('seed.sql is idempotent and populates sample data', async () => {
  const db = getDb();
  await seedDatabase(db);
  const count = await db.get('SELECT COUNT(*) AS total FROM users');
  assert.equal(count.total, 5);
});

test('runInTransaction rolls back all writes when an error occurs', async () => {
  const db = getDb();
  await assert.rejects(
    runInTransaction(async (txDb) => {
      await txDb.run('INSERT INTO skills (name) VALUES (?)', ['TempRollbackSkill']);
      throw new Error('Force rollback');
    }),
    /Force rollback/
  );
  const row = await db.get('SELECT id FROM skills WHERE name = ?', ['TempRollbackSkill']);
  assert.equal(row, undefined);
});

test('POST /api/v1/auth/register creates client & freelancer with bcrypt hashes', async () => {
  const clientRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Client',
      email: 'TestClient@Example.com',
      password: 'Password123',
      role: 'client',
      bio: 'Hiring backend engineers',
    }),
  });
  const clientBody = await clientRes.json();

  assert.equal(clientRes.status, 201);
  assert.equal(clientBody.success, true);
  assert.ok(clientBody.data.token);
  assert.equal(clientBody.data.user.email, 'testclient@example.com');
  assert.equal(clientBody.data.user.role, 'client');
  assert.equal(clientBody.data.user.password_hash, undefined);
  clientToken = clientBody.data.token;

  const db = getDb();
  const stored = await db.get('SELECT password_hash FROM users WHERE email = ?', [
    'testclient@example.com',
  ]);
  assert.match(stored.password_hash, /^\$2[aby]\$/);
  assert.notEqual(stored.password_hash, 'Password123');

  const freelancerRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Freelancer',
      email: 'freelancer@example.com',
      password: 'Password123',
      role: 'freelancer',
      hourly_rate: 45,
    }),
  });
  const freelancerBody = await freelancerRes.json();

  assert.equal(freelancerRes.status, 201);
  assert.equal(freelancerBody.data.user.role, 'freelancer');
  assert.equal(freelancerBody.data.user.hourly_rate, 45);
  assert.equal(freelancerBody.data.user.password_hash, undefined);
  freelancerToken = freelancerBody.data.token;
});

test('POST /api/v1/auth/register blocks duplicate emails, weak passwords, and admin role', async () => {
  const dupRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Duplicate',
      email: 'testclient@example.com',
      password: 'Password123',
      role: 'client',
    }),
  });
  assert.equal(dupRes.status, 409);

  const weakRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Weak User',
      email: 'weak@example.com',
      password: 'short',
      role: 'client',
    }),
  });
  assert.equal(weakRes.status, 400);

  const badEmailRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Bad Email',
      email: 'not-an-email',
      password: 'Password123',
      role: 'client',
    }),
  });
  assert.equal(badEmailRes.status, 400);

  const adminRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Fake Admin',
      email: 'fakeadmin@example.com',
      password: 'Password123',
      role: 'admin',
    }),
  });
  assert.equal(adminRes.status, 403);
});

test('POST /api/v1/auth/login validates credentials safely', async () => {
  const okRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'testclient@example.com',
      password: 'Password123',
    }),
  });
  const okBody = await okRes.json();

  assert.equal(okRes.status, 200);
  assert.equal(okBody.success, true);
  assert.ok(okBody.data.token);
  assert.equal(okBody.data.user.password_hash, undefined);

  const wrongPwRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'testclient@example.com',
      password: 'WrongPassword99',
    }),
  });
  const wrongPwBody = await wrongPwRes.json();
  assert.equal(wrongPwRes.status, 401);
  assert.equal(wrongPwBody.error.message, 'Invalid email or password');

  const unknownEmailRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'nobody@example.com',
      password: 'Password123',
    }),
  });
  const unknownEmailBody = await unknownEmailRes.json();
  assert.equal(unknownEmailRes.status, 401);
  assert.equal(unknownEmailBody.error.message, 'Invalid email or password');
});

test('GET /api/v1/auth/me enforces JWT authentication', async () => {
  const noTokenRes = await fetch(`${baseUrl}/api/v1/auth/me`);
  assert.equal(noTokenRes.status, 401);

  const badHeaderRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: 'Basic abc123' },
  });
  assert.equal(badHeaderRes.status, 401);

  const tamperedRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${clientToken}tampered` },
  });
  assert.equal(tamperedRes.status, 401);

  const expiredToken = jwt.sign({ id: 2, role: 'client' }, process.env.JWT_SECRET, {
    expiresIn: '-1s',
  });
  const expiredRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${expiredToken}` },
  });
  assert.equal(expiredRes.status, 401);

  // Seeded freelancer Priya (id=4) has skills via user_skills join.
  const priyaToken = jwt.sign({ id: 4, role: 'freelancer' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
  const okRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${priyaToken}` },
  });
  const okBody = await okRes.json();

  assert.equal(okRes.status, 200);
  assert.equal(okBody.data.user.email, 'priya.dev@lg7.local');
  assert.equal(okBody.data.user.password_hash, undefined);
  assert.ok(okBody.data.user.skills.length >= 3);
});

test('Deactivated accounts are rejected by auth middleware', async () => {
  const db = getDb();
  await db.run('UPDATE users SET is_active = 0 WHERE email = ?', ['freelancer@example.com']);

  const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${freelancerToken}` },
  });
  assert.equal(res.status, 401);

  // Restore active state for RBAC test below.
  await db.run('UPDATE users SET is_active = 1 WHERE email = ?', ['freelancer@example.com']);
});

test('Role-based authorization enforces Admin, Client, and Freelancer permissions', async () => {
  // Live admin route in main app
  const adminOk = await fetch(`${baseUrl}/api/v1/auth/admin/status`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const adminBody = await adminOk.json();
  assert.equal(adminOk.status, 200);
  assert.equal(adminBody.data.counts.users >= 5, true);

  const clientDeniedAdmin = await fetch(`${baseUrl}/api/v1/auth/admin/status`, {
    headers: { Authorization: `Bearer ${clientToken}` },
  });
  assert.equal(clientDeniedAdmin.status, 403);

  const freelancerDeniedAdmin = await fetch(`${baseUrl}/api/v1/auth/admin/status`, {
    headers: { Authorization: `Bearer ${freelancerToken}` },
  });
  assert.equal(freelancerDeniedAdmin.status, 403);

  // Verify authorize() across all three role endpoints
  assert.equal(
    (await fetch(`${rbacBaseUrl}/client-only`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    })).status,
    200
  );
  assert.equal(
    (await fetch(`${rbacBaseUrl}/client-only`, {
      headers: { Authorization: `Bearer ${freelancerToken}` },
    })).status,
    403
  );
  assert.equal(
    (await fetch(`${rbacBaseUrl}/freelancer-only`, {
      headers: { Authorization: `Bearer ${freelancerToken}` },
    })).status,
    200
  );
  assert.equal(
    (await fetch(`${rbacBaseUrl}/freelancer-only`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    })).status,
    403
  );
  assert.equal(
    (await fetch(`${rbacBaseUrl}/admin-only`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })).status,
    200
  );
  assert.equal(
    (await fetch(`${rbacBaseUrl}/admin-only`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    })).status,
    403
  );
});
