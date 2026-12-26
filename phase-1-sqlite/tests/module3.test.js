const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

const app = require('../src/app');
const { connectDb, getDb, closeDb } = require('../src/config/database');
const { seedDatabase } = require('../src/db/seed');

let server;
let baseUrl;
let adminToken;
let client1Token; // seeded id=2 (Ananya)
let client2Token; // seeded id=3 (Rahul)
let freelancerToken; // seeded id=4 (Priya)
let createdSkillId;
let createdGigId;

function authHeader(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

test.before(async () => {
  const db = await connectDb(':memory:');
  await seedDatabase(db);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  adminToken = jwt.sign({ id: 1, role: 'admin' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
  client1Token = jwt.sign({ id: 2, role: 'client' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
  client2Token = jwt.sign({ id: 3, role: 'client' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
  freelancerToken = jwt.sign({ id: 4, role: 'freelancer' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await closeDb();
});

test('Skills CRUD works with Admin authorization and public reads', async () => {
  // Public list
  const listRes = await fetch(`${baseUrl}/api/v1/skills`);
  const listBody = await listRes.json();
  assert.equal(listRes.status, 200);
  assert.ok(listBody.data.skills.length >= 6);

  // Search filter
  const searchRes = await fetch(`${baseUrl}/api/v1/skills?search=Node`);
  const searchBody = await searchRes.json();
  assert.equal(searchRes.status, 200);
  assert.equal(searchBody.data.skills.length, 1);
  assert.equal(searchBody.data.skills[0].name, 'Node.js');

  // Non-admin blocked from creating skills
  const unauthRes = await fetch(`${baseUrl}/api/v1/skills`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'GraphQL' }),
  });
  assert.equal(unauthRes.status, 401);

  const clientDenied = await fetch(`${baseUrl}/api/v1/skills`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({ name: 'GraphQL' }),
  });
  assert.equal(clientDenied.status, 403);

  const freelancerDenied = await fetch(`${baseUrl}/api/v1/skills`, {
    method: 'POST',
    headers: authHeader(freelancerToken),
    body: JSON.stringify({ name: 'GraphQL' }),
  });
  assert.equal(freelancerDenied.status, 403);

  // Admin creates skill
  const createRes = await fetch(`${baseUrl}/api/v1/skills`, {
    method: 'POST',
    headers: authHeader(adminToken),
    body: JSON.stringify({ name: 'GraphQL' }),
  });
  const createBody = await createRes.json();
  assert.equal(createRes.status, 201);
  assert.equal(createBody.data.skill.name, 'GraphQL');
  createdSkillId = createBody.data.skill.id;

  // Duplicate skill name (case-insensitive) rejected
  const dupRes = await fetch(`${baseUrl}/api/v1/skills`, {
    method: 'POST',
    headers: authHeader(adminToken),
    body: JSON.stringify({ name: 'graphql' }),
  });
  assert.equal(dupRes.status, 409);

  // Get single skill
  const getRes = await fetch(`${baseUrl}/api/v1/skills/${createdSkillId}`);
  const getBody = await getRes.json();
  assert.equal(getRes.status, 200);
  assert.equal(getBody.data.skill.name, 'GraphQL');

  // Admin updates skill
  const updateRes = await fetch(`${baseUrl}/api/v1/skills/${createdSkillId}`, {
    method: 'PUT',
    headers: authHeader(adminToken),
    body: JSON.stringify({ name: 'Docker' }),
  });
  const updateBody = await updateRes.json();
  assert.equal(updateRes.status, 200);
  assert.equal(updateBody.data.skill.name, 'Docker');

  // Non-admin blocked from deleting skill
  const delDenied = await fetch(`${baseUrl}/api/v1/skills/${createdSkillId}`, {
    method: 'DELETE',
    headers: authHeader(client1Token),
  });
  assert.equal(delDenied.status, 403);

  // Validation error for bad ID & missing skill
  assert.equal((await fetch(`${baseUrl}/api/v1/skills/abc`)).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/v1/skills/99999`)).status, 404);
});

test('Freelancer manages own skills via user_skills', async () => {
  // Client cannot access freelancer skill endpoints
  const clientDenied = await fetch(`${baseUrl}/api/v1/users/me/skills`, {
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  assert.equal(clientDenied.status, 403);

  // Freelancer lists own seeded skills
  const getRes = await fetch(`${baseUrl}/api/v1/users/me/skills`, {
    headers: { Authorization: `Bearer ${freelancerToken}` },
  });
  const getBody = await getRes.json();
  assert.equal(getRes.status, 200);
  assert.equal(getBody.data.skills.length, 4);

  // Add new skill (Docker = createdSkillId) and existing skill (1) idempotently
  const addRes = await fetch(`${baseUrl}/api/v1/users/me/skills`, {
    method: 'POST',
    headers: authHeader(freelancerToken),
    body: JSON.stringify({ skill_ids: [createdSkillId, 1] }),
  });
  const addBody = await addRes.json();
  assert.equal(addRes.status, 200);
  assert.equal(addBody.data.skills.length, 5);

  // Reject unknown skill ID (transaction rollback)
  const badSkillRes = await fetch(`${baseUrl}/api/v1/users/me/skills`, {
    method: 'POST',
    headers: authHeader(freelancerToken),
    body: JSON.stringify({ skill_ids: [99999] }),
  });
  assert.equal(badSkillRes.status, 400);

  // Remove skill
  const delRes = await fetch(`${baseUrl}/api/v1/users/me/skills/${createdSkillId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${freelancerToken}` },
  });
  const delBody = await delRes.json();
  assert.equal(delRes.status, 200);
  assert.equal(delBody.data.skills.length, 4);

  // Removing missing assignment returns 404
  const delAgainRes = await fetch(`${baseUrl}/api/v1/users/me/skills/${createdSkillId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${freelancerToken}` },
  });
  assert.equal(delAgainRes.status, 404);

  // Replace all skills atomically
  const putRes = await fetch(`${baseUrl}/api/v1/users/me/skills`, {
    method: 'PUT',
    headers: authHeader(freelancerToken),
    body: JSON.stringify({ skill_ids: [1, 2, 3] }),
  });
  const putBody = await putRes.json();
  assert.equal(putRes.status, 200);
  assert.deepEqual(
    putBody.data.skills.map((s) => s.id),
    [2, 1, 3]
  );

  // Verify /auth/me reflects updated skills
  const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${freelancerToken}` },
  });
  const meBody = await meRes.json();
  assert.equal(meBody.data.user.skills.length, 3);
});

test('Clients create gigs with skills; non-clients are blocked', async () => {
  const freelancerDenied = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(freelancerToken),
    body: JSON.stringify({
      title: 'Unauthorized Gig',
      description: 'Freelancers must not be allowed to create gigs',
      budget: 500,
    }),
  });
  assert.equal(freelancerDenied.status, 403);

  const adminDenied = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(adminToken),
    body: JSON.stringify({
      title: 'Admin Gig',
      description: 'Only client role should create new gigs',
      budget: 500,
    }),
  });
  assert.equal(adminDenied.status, 403);

  // Invalid date / budget / unknown skill rejected
  const badBudget = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({
      title: 'Bad Budget Gig',
      description: 'Testing negative budget rejection rule',
      budget: -50,
    }),
  });
  assert.equal(badBudget.status, 400);

  const badDate = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({
      title: 'Bad Date Gig',
      description: 'Testing invalid calendar date rejection',
      budget: 400,
      deadline: '2027-02-30',
    }),
  });
  assert.equal(badDate.status, 400);

  const unknownSkill = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({
      title: 'Unknown Skill Gig',
      description: 'Should roll back when skill ID does not exist',
      budget: 400,
      skill_ids: [1, 99999],
    }),
  });
  assert.equal(unknownSkill.status, 400);

  const db = getDb();
  const rolledBack = await db.get('SELECT id FROM gigs WHERE title = ?', [
    'Unknown Skill Gig',
  ]);
  assert.equal(rolledBack, undefined);

  // Valid gig creation with skill_ids
  const createRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({
      title: 'Build Inventory API',
      description: 'Create a REST API for inventory tracking with Express and SQLite.',
      budget: 950,
      deadline: '2027-03-15',
      skill_ids: [1, 3, createdSkillId],
    }),
  });
  const createBody = await createRes.json();
  assert.equal(createRes.status, 201);
  assert.equal(createBody.data.gig.status, 'open');
  assert.equal(createBody.data.gig.client_name, 'Ananya Client');
  assert.equal(createBody.data.gig.skills.length, 3);
  createdGigId = createBody.data.gig.id;
});

test('Gigs list supports pagination, search, filtering, sorting, and resists SQL injection', async () => {
  // Pagination
  const page1Res = await fetch(`${baseUrl}/api/v1/gigs?page=1&limit=2&sort=budget_asc`);
  const page1 = await page1Res.json();
  assert.equal(page1Res.status, 200);
  assert.equal(page1.data.gigs.length, 2);
  assert.equal(page1.data.pagination.page, 1);
  assert.equal(page1.data.pagination.limit, 2);
  assert.equal(page1.data.pagination.total, 4);
  assert.equal(page1.data.pagination.totalPages, 2);
  assert.equal(page1.data.pagination.hasNextPage, true);
  assert.ok(page1.data.gigs[0].budget <= page1.data.gigs[1].budget);

  const page2Res = await fetch(`${baseUrl}/api/v1/gigs?page=2&limit=2&sort=budget_asc`);
  const page2 = await page2Res.json();
  assert.equal(page2.data.gigs.length, 2);
  assert.equal(page2.data.pagination.hasPrevPage, true);
  assert.equal(page2.data.pagination.hasNextPage, false);

  // Search + status + budget + skill filter
  const searchRes = await fetch(
    `${baseUrl}/api/v1/gigs?search=Inventory&status=open&minBudget=800&maxBudget=1000&skill=Docker`
  );
  const searchBody = await searchRes.json();
  assert.equal(searchRes.status, 200);
  assert.equal(searchBody.data.gigs.length, 1);
  assert.equal(searchBody.data.gigs[0].id, createdGigId);

  // Invalid query parameters rejected
  assert.equal(
    (await fetch(`${baseUrl}/api/v1/gigs?minBudget=900&maxBudget=100`)).status,
    400
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/v1/gigs?sort=budget;DROP TABLE gigs;--`)).status,
    400
  );
  assert.equal((await fetch(`${baseUrl}/api/v1/gigs?limit=100`)).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/v1/gigs?status=invalid`)).status, 400);

  // SQL injection string in search is safely treated as plain text
  const sqliRes = await fetch(
    `${baseUrl}/api/v1/gigs?search=${encodeURIComponent("' OR 1=1 --")}`
  );
  const sqliBody = await sqliRes.json();
  assert.equal(sqliRes.status, 200);
  assert.equal(sqliBody.data.gigs.length, 0);
});

test('Client ownership authorization protects gig edits, gig skills, cancel, and delete', async () => {
  // Another client cannot edit client1's gig
  const otherClientEdit = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}`, {
    method: 'PUT',
    headers: authHeader(client2Token),
    body: JSON.stringify({ title: 'Hijacked Title' }),
  });
  assert.equal(otherClientEdit.status, 403);

  // Freelancer cannot edit client1's gig
  const freelancerEdit = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}`, {
    method: 'PUT',
    headers: authHeader(freelancerToken),
    body: JSON.stringify({ title: 'Freelancer Edit' }),
  });
  assert.equal(freelancerEdit.status, 403);

  // Owner cannot directly set status via PUT
  const statusBypass = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}`, {
    method: 'PUT',
    headers: authHeader(client1Token),
    body: JSON.stringify({ status: 'completed' }),
  });
  assert.equal(statusBypass.status, 400);

  // Owner updates gig details
  const ownerEdit = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}`, {
    method: 'PUT',
    headers: authHeader(client1Token),
    body: JSON.stringify({ title: 'Build Inventory & Billing API', budget: 1050 }),
  });
  const ownerEditBody = await ownerEdit.json();
  assert.equal(ownerEdit.status, 200);
  assert.equal(ownerEditBody.data.gig.title, 'Build Inventory & Billing API');
  assert.equal(ownerEditBody.data.gig.budget, 1050);

  // Another client cannot modify gig skills
  const otherSkillAdd = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}/skills`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({ skill_ids: [2] }),
  });
  assert.equal(otherSkillAdd.status, 403);

  // Owner adds, replaces, and removes gig skills
  const addSkillRes = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}/skills`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({ skill_ids: [2, 6] }),
  });
  assert.equal(addSkillRes.status, 200);
  assert.equal((await addSkillRes.json()).data.gig.skills.length, 5);

  const removeSkillRes = await fetch(
    `${baseUrl}/api/v1/gigs/${createdGigId}/skills/6`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${client1Token}` },
    }
  );
  assert.equal(removeSkillRes.status, 200);
  assert.equal((await removeSkillRes.json()).data.gig.skills.length, 4);

  const replaceSkillRes = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}/skills`, {
    method: 'PUT',
    headers: authHeader(client1Token),
    body: JSON.stringify({ skill_ids: [1, 2] }),
  });
  assert.equal(replaceSkillRes.status, 200);
  assert.equal((await replaceSkillRes.json()).data.gig.skills.length, 2);

  // Cannot edit or delete a gig that is already in_progress / contracted (seeded gig #1)
  const editContracted = await fetch(`${baseUrl}/api/v1/gigs/1`, {
    method: 'PUT',
    headers: authHeader(client1Token),
    body: JSON.stringify({ budget: 9999 }),
  });
  assert.equal(editContracted.status, 409);

  const deleteContracted = await fetch(`${baseUrl}/api/v1/gigs/1`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  assert.equal(deleteContracted.status, 409);

  // Another client cannot cancel or delete client1's gig
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    403
  );

  // Owner cancels open gig, cannot cancel twice
  const cancelRes = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}/cancel`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  assert.equal(cancelRes.status, 200);
  assert.equal((await cancelRes.json()).data.gig.status, 'cancelled');

  const cancelAgainRes = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}/cancel`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  assert.equal(cancelAgainRes.status, 409);

  // Owner deletes the non-contracted gig
  const deleteRes = await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  assert.equal(deleteRes.status, 200);

  // Confirm deleted gig returns 404
  assert.equal((await fetch(`${baseUrl}/api/v1/gigs/${createdGigId}`)).status, 404);

  // Admin deletes the temporary Docker skill created in test 1
  const delSkillRes = await fetch(`${baseUrl}/api/v1/skills/${createdSkillId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delSkillRes.status, 200);
});
