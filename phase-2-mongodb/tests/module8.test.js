const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

const app = require('../src/app');
const { startTestMongo, stopTestMongo } = require('./helpers/mongoTestServer');
const { seedDatabase } = require('../src/db/seed');
const User = require('../src/models/User.model');
const Skill = require('../src/models/Skill.model');
const Gig = require('../src/models/Gig.model');
const Bid = require('../src/models/Bid.model');
const Contract = require('../src/models/Contract.model');
const Milestone = require('../src/models/Milestone.model');
const Review = require('../src/models/Review.model');

let server;
let baseUrl;
let seededUsers;
let adminToken;
let clientToken;
let freelancerToken;

test.before(async () => {
  const ctx = await startTestMongo();
  seededUsers = ctx.users;

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  adminToken = jwt.sign(
    { id: seededUsers['admin@lg7.local']._id.toString(), role: 'admin' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await stopTestMongo();
});

test('GET / and GET /api/v1/health report connected MongoDB database', async () => {
  const rootRes = await fetch(`${baseUrl}/`);
  assert.equal(rootRes.status, 200);
  assert.equal((await rootRes.json()).success, true);

  const healthRes = await fetch(`${baseUrl}/api/v1/health`);
  const healthBody = await healthRes.json();
  assert.equal(healthRes.status, 200);
  assert.equal(healthBody.data.phase, 'phase-2-mongodb');
  assert.equal(healthBody.data.database, 'connected');
  assert.deepEqual(healthBody.data.modules, [8, 9, 10]);
});

test('All 7 Mongoose models exist, seed is idempotent, and schema validation/unique rules hold', async () => {
  // Run seed a second time to verify idempotency.
  await seedDatabase();

  assert.equal(await User.countDocuments(), 5);
  assert.equal(await Skill.countDocuments(), 6);
  assert.equal(await Gig.countDocuments(), 3);
  assert.equal(await Bid.countDocuments(), 3);
  assert.equal(await Contract.countDocuments(), 2);
  assert.equal(await Milestone.countDocuments(), 4);
  assert.equal(await Review.countDocuments(), 2);

  // Case-insensitive unique skill name enforced
  await assert.rejects(() => Skill.create({ name: 'node.js' }), /duplicate key/i);

  // Review rating outside 1..5 rejected by Mongoose schema
  const existingContract = await Contract.findOne({ status: 'completed' });
  await assert.rejects(
    () =>
      Review.create({
        contract: existingContract._id,
        reviewer: seededUsers['karthik.dev@lg7.local']._id,
        reviewee: seededUsers['ananya.client@lg7.local']._id,
        rating: 6,
      }),
    /between 1 and 5/i
  );

  // Self-review rejected by Mongoose pre-validate hook
  await assert.rejects(
    () =>
      Review.create({
        contract: existingContract._id,
        reviewer: seededUsers['karthik.dev@lg7.local']._id,
        reviewee: seededUsers['karthik.dev@lg7.local']._id,
        rating: 5,
      }),
    /cannot review themselves/i
  );

  // Duplicate contract for the same gig blocked by unique index
  const anyGig = await Gig.findOne({ status: 'completed' });
  const anyBid = await Bid.findOne({ status: 'rejected' });
  await assert.rejects(
    () =>
      Contract.create({
        gig: anyGig._id,
        bid: anyBid._id,
        client: seededUsers['ananya.client@lg7.local']._id,
        freelancer: seededUsers['karthik.dev@lg7.local']._id,
        agreedAmount: 820,
      }),
    /duplicate key/i
  );
});

test('POST /api/v1/auth/register hashes passwords with bcrypt, blocks admin signup and duplicates', async () => {
  const clientRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Meera Client',
      email: 'Meera.Client@Example.com',
      password: 'Password123',
      role: 'client',
      bio: 'Looking for MERN developers',
    }),
  });
  const clientBody = await clientRes.json();
  assert.equal(clientRes.status, 201);
  assert.equal(clientBody.data.user.email, 'meera.client@example.com');
  assert.equal(clientBody.data.user.passwordHash, undefined);
  assert.ok(clientBody.data.token);
  clientToken = clientBody.data.token;

  const stored = await User.findOne({ email: 'meera.client@example.com' }).select('+passwordHash');
  assert.match(stored.passwordHash, /^\$2[aby]\$/);
  assert.notEqual(stored.passwordHash, 'Password123');

  const freelancerRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Dev Freelancer',
      email: 'dev.free@example.com',
      password: 'Password123',
      role: 'freelancer',
      hourlyRate: 50,
    }),
  });
  assert.equal(freelancerRes.status, 201);
  freelancerToken = (await freelancerRes.json()).data.token;

  // Duplicate email -> 409
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Dup',
          email: 'meera.client@example.com',
          password: 'Password123',
          role: 'client',
        }),
      })
    ).status,
    409
  );

  // Admin self-registration blocked -> 403
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Fake Admin',
          email: 'fake.admin@example.com',
          password: 'Password123',
          role: 'admin',
        }),
      })
    ).status,
    403
  );

  // Weak password -> 400
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Weak Pw',
          email: 'weak@example.com',
          password: 'abc',
          role: 'client',
        }),
      })
    ).status,
    400
  );
});

test('Login, /me populate, expired/tampered JWT rejection, deactivated user, and RBAC', async () => {
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'meera.client@example.com', password: 'Password123' }),
  });
  const loginBody = await loginRes.json();
  assert.equal(loginRes.status, 200);
  assert.ok(loginBody.data.token);
  assert.equal(loginBody.data.user.passwordHash, undefined);

  // Generic 401 on wrong password & unknown email
  for (const creds of [
    { email: 'meera.client@example.com', password: 'WrongPassword1' },
    { email: 'nobody@example.com', password: 'Password123' },
  ]) {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(creds),
    });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error.message, 'Invalid email or password');
  }

  // Missing, tampered, expired tokens rejected
  assert.equal((await fetch(`${baseUrl}/api/v1/auth/me`)).status, 401);
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${clientToken}x` },
      })
    ).status,
    401
  );
  const expired = jwt.sign(
    { id: seededUsers['ananya.client@lg7.local']._id.toString(), role: 'client' },
    process.env.JWT_SECRET,
    { expiresIn: '-1s' }
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${expired}` },
      })
    ).status,
    401
  );

  // /auth/me populates skills for seeded freelancer Priya
  const priyaToken = jwt.sign(
    { id: seededUsers['priya.dev@lg7.local']._id.toString(), role: 'freelancer' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${priyaToken}` },
  });
  const meBody = await meRes.json();
  assert.equal(meRes.status, 200);
  assert.equal(meBody.data.user.skills.length, 4);
  assert.ok(meBody.data.user.skills[0].name);

  // Deactivated user blocked by auth middleware
  await User.updateOne({ email: 'dev.free@example.com' }, { $set: { isActive: false } });
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${freelancerToken}` },
      })
    ).status,
    401
  );
  await User.updateOne({ email: 'dev.free@example.com' }, { $set: { isActive: true } });

  // Admin status RBAC check
  const adminOk = await fetch(`${baseUrl}/api/v1/auth/admin/status`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminOk.status, 200);
  assert.equal((await adminOk.json()).data.counts.skills, 6);

  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/auth/admin/status`, {
        headers: { Authorization: `Bearer ${clientToken}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/auth/admin/status`, {
        headers: { Authorization: `Bearer ${freelancerToken}` },
      })
    ).status,
    403
  );
});

test('Malformed JSON and unknown routes return clean centralized errors', async () => {
  assert.equal((await fetch(`${baseUrl}/api/v1/does-not-exist`)).status, 404);
  const badJson = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid',
  });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.message, 'Invalid JSON payload');
});
