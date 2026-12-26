const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

const app = require('../src/app');
const { startTestMongo, stopTestMongo } = require('./helpers/mongoTestServer');

let server;
let baseUrl;
let adminToken;
let priyaId;
let mongoSkillId;

test.before(async () => {
  const ctx = await startTestMongo();
  priyaId = ctx.users['priya.dev@lg7.local']._id.toString();
  mongoSkillId = ctx.skills['MongoDB']._id.toString();

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  adminToken = jwt.sign(
    { id: ctx.users['admin@lg7.local']._id.toString(), role: 'admin' },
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

test('Gigs search, multi-filter, sort, and pagination return accurate metadata', async () => {
  // Pagination + budget ascending sort
  const p1 = await (
    await fetch(`${baseUrl}/api/v1/gigs?page=1&limit=2&sort=budget_asc`)
  ).json();
  assert.equal(p1.data.gigs.length, 2);
  assert.equal(p1.data.pagination.total, 3);
  assert.equal(p1.data.pagination.totalPages, 2);
  assert.equal(p1.data.pagination.hasNextPage, true);
  assert.ok(p1.data.gigs[0].budget <= p1.data.gigs[1].budget);

  const p2 = await (
    await fetch(`${baseUrl}/api/v1/gigs?page=2&limit=2&sort=budget_asc`)
  ).json();
  assert.equal(p2.data.gigs.length, 1);
  assert.equal(p2.data.pagination.hasPrevPage, true);
  assert.equal(p2.data.pagination.hasNextPage, false);

  // Combined search + status + budget + skill filter
  const filtered = await (
    await fetch(
      `${baseUrl}/api/v1/gigs?search=Portfolio&status=open&minBudget=400&maxBudget=600&skill=MongoDB`
    )
  ).json();
  assert.equal(filtered.data.gigs.length, 1);
  assert.equal(filtered.data.gigs[0].title, 'Create Portfolio Website API');
  assert.equal(filtered.data.gigs[0].client.name, 'Rahul Client');

  // Filter by skillId
  const bySkillId = await (
    await fetch(`${baseUrl}/api/v1/gigs?skillId=${mongoSkillId}`)
  ).json();
  assert.equal(bySkillId.data.gigs.length, 2);

  // Regex special chars in search do not crash or match unintended documents
  const regexSafe = await fetch(
    `${baseUrl}/api/v1/gigs?search=${encodeURIComponent('.*(?')}`
  );
  assert.equal(regexSafe.status, 200);
  assert.equal((await regexSafe.json()).data.gigs.length, 0);

  // Non-matching skill name returns clean empty list with pagination
  const noSkill = await (await fetch(`${baseUrl}/api/v1/gigs?skill=COBOL`)).json();
  assert.equal(noSkill.data.gigs.length, 0);
  assert.equal(noSkill.data.pagination.total, 0);
});

test('Users directory search, role/rate filters, and privacy projection', async () => {
  const pubRes = await fetch(
    `${baseUrl}/api/v1/users?role=freelancer&minRate=30&maxRate=40&sort=rate_asc`
  );
  const pubBody = await pubRes.json();
  assert.equal(pubRes.status, 200);
  assert.equal(pubBody.data.users.length, 1);
  assert.equal(pubBody.data.users[0].name, 'Priya Freelancer');
  // Public directory must never expose email or passwordHash
  assert.equal(pubBody.data.users[0].email, undefined);
  assert.equal(pubBody.data.users[0].passwordHash, undefined);
  assert.ok(pubBody.data.users[0].skills.length >= 3);

  // Admin sees emails but never passwordHash
  const adminRes = await fetch(`${baseUrl}/api/v1/users?role=freelancer`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const adminBody = await adminRes.json();
  assert.equal(adminRes.status, 200);
  assert.ok(adminBody.data.users[0].email);
  assert.equal(adminBody.data.users[0].passwordHash, undefined);
});

test('Reviews filtering, sorting, pagination, and rating summary work accurately', async () => {
  const res = await fetch(`${baseUrl}/api/v1/users/${priyaId}/reviews?minRating=4&sort=highest`);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.data.ratingSummary.avgRating, 5);
  assert.equal(body.data.ratingSummary.totalReviews, 1);
  assert.equal(body.data.ratingSummary.ratingBreakdown[5], 1);
  assert.equal(body.data.reviews.length, 1);
});

test('NoSQL injection attempts, invalid ObjectIds, bad sorts, and X-Powered-By are handled securely', async () => {
  // X-Powered-By header disabled
  const healthRes = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(healthRes.headers.get('x-powered-by'), null);

  // MongoDB operator injection in JSON body blocked (400)
  const bodyInj = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: { $ne: '' }, password: { $ne: '' } }),
  });
  assert.equal(bodyInj.status, 400);
  assert.match((await bodyInj.json()).error.message, /disallowed query operators/i);

  // Dotted keys in JSON body blocked (400)
  const dotInj = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 'profile.role': 'admin', password: 'Password123' }),
  });
  assert.equal(dotInj.status, 400);

  // Operator injection in query string blocked (400)
  const queryInj = await fetch(`${baseUrl}/api/v1/gigs?status%5B%24ne%5D=open`);
  assert.equal(queryInj.status, 400);

  // Invalid ObjectIds return 400 across resources
  for (const endpoint of [
    '/api/v1/users/not-an-id',
    '/api/v1/skills/not-an-id',
    '/api/v1/gigs/not-an-id',
    '/api/v1/reviews/not-an-id',
  ]) {
    assert.equal((await fetch(`${baseUrl}${endpoint}`)).status, 400);
  }

  // Bad pagination, bad sort, inverted budget range rejected
  assert.equal((await fetch(`${baseUrl}/api/v1/gigs?limit=100`)).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/v1/gigs?page=0`)).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/v1/gigs?sort=__proto__`)).status, 400);
  assert.equal(
    (await fetch(`${baseUrl}/api/v1/gigs?minBudget=900&maxBudget=100`)).status,
    400
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/v1/reviews?minRating=5&maxRating=1`)).status,
    400
  );
});
