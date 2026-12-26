const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

const app = require('../src/app');
const { startTestMongo, stopTestMongo } = require('./helpers/mongoTestServer');
const Contract = require('../src/models/Contract.model');
const Bid = require('../src/models/Bid.model');
const Gig = require('../src/models/Gig.model');

let server;
let baseUrl;
let adminToken;
let client1Token; // Ananya
let client2Token; // Rahul
let freelancer1Token; // Priya
let freelancer2Token; // Karthik
let freelancer1Id;
let seededSkills;

function authHeader(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

test.before(async () => {
  const ctx = await startTestMongo();
  seededSkills = ctx.skills;
  freelancer1Id = ctx.users['priya.dev@lg7.local']._id.toString();

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  adminToken = jwt.sign(
    { id: ctx.users['admin@lg7.local']._id.toString(), role: 'admin' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  client1Token = jwt.sign(
    { id: ctx.users['ananya.client@lg7.local']._id.toString(), role: 'client' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  client2Token = jwt.sign(
    { id: ctx.users['rahul.client@lg7.local']._id.toString(), role: 'client' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  freelancer1Token = jwt.sign(
    { id: ctx.users['priya.dev@lg7.local']._id.toString(), role: 'freelancer' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  freelancer2Token = jwt.sign(
    { id: ctx.users['karthik.dev@lg7.local']._id.toString(), role: 'freelancer' },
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

test('Users & Skills full CRUD with populate, RBAC, and profile skill management', async () => {
  // Admin creates user
  const createUserRes = await fetch(`${baseUrl}/api/v1/users`, {
    method: 'POST',
    headers: authHeader(adminToken),
    body: JSON.stringify({
      name: 'Temp Freelancer',
      email: 'temp.free@example.com',
      password: 'Password123',
      role: 'freelancer',
      hourlyRate: 28,
      skills: [seededSkills['Node.js']._id.toString()],
    }),
  });
  const createdUser = (await createUserRes.json()).data.user;
  assert.equal(createUserRes.status, 201);
  assert.equal(createdUser.skills[0].name, 'Node.js');
  assert.equal(createdUser.passwordHash, undefined);

  // Non-admin blocked from creating/deleting users
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/users`, {
        method: 'POST',
        headers: authHeader(client1Token),
        body: JSON.stringify({
          name: 'Blocked',
          email: 'blocked@example.com',
          password: 'Password123',
          role: 'client',
        }),
      })
    ).status,
    403
  );

  // Update own profile via /users/me (and block role self-escalation)
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/users/me`, {
        method: 'PUT',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ role: 'admin' }),
      })
    ).status,
    403
  );
  const updateMeRes = await fetch(`${baseUrl}/api/v1/users/me`, {
    method: 'PUT',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({ bio: 'Updated MongoDB & Mongoose specialist' }),
  });
  assert.equal(updateMeRes.status, 200);
  assert.equal((await updateMeRes.json()).data.user.bio, 'Updated MongoDB & Mongoose specialist');

  // Cannot delete user linked to contracts (Priya), can delete unlinked temp user
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/users/${freelancer1Id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).status,
    409
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/users/${createdUser._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).status,
    200
  );

  // Skills CRUD (Admin creates, updates, deletes; non-admin blocked)
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/skills`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ name: 'Docker' }),
      })
    ).status,
    403
  );
  const createSkillRes = await fetch(`${baseUrl}/api/v1/skills`, {
    method: 'POST',
    headers: authHeader(adminToken),
    body: JSON.stringify({ name: 'Docker' }),
  });
  assert.equal(createSkillRes.status, 201);
  const dockerId = (await createSkillRes.json()).data.skill._id;

  // Duplicate case-insensitive skill -> 409
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/skills`, {
        method: 'POST',
        headers: authHeader(adminToken),
        body: JSON.stringify({ name: 'docker' }),
      })
    ).status,
    409
  );

  // Freelancer adds/removes skill on profile
  const addSkillRes = await fetch(`${baseUrl}/api/v1/users/me/skills`, {
    method: 'POST',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({ skillIds: [dockerId] }),
  });
  assert.equal(addSkillRes.status, 200);
  assert.ok((await addSkillRes.json()).data.skills.some((s) => s._id === dockerId));

  // Admin updates skill name
  const updSkillRes = await fetch(`${baseUrl}/api/v1/skills/${dockerId}`, {
    method: 'PUT',
    headers: authHeader(adminToken),
    body: JSON.stringify({ name: 'Docker Containers' }),
  });
  assert.equal(updSkillRes.status, 200);
  assert.equal((await updSkillRes.json()).data.skill.name, 'Docker Containers');

  // Admin deletes skill -> automatically pulled from freelancer profile
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/skills/${dockerId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).status,
    200
  );
  const mySkillsAfter = await (
    await fetch(`${baseUrl}/api/v1/users/me/skills`, {
      headers: { Authorization: `Bearer ${freelancer1Token}` },
    })
  ).json();
  assert.equal(mySkillsAfter.data.skills.some((s) => s._id === dockerId), false);
});

test('Gigs CRUD, populate references, and client ownership authorization', async () => {
  const createRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      title: 'Build Mongoose Analytics API',
      description: 'Create aggregation pipelines, filters, and populated endpoints.',
      budget: 900,
      deadline: '2027-04-01',
      skillIds: [seededSkills['MongoDB']._id.toString(), seededSkills['Mongoose']._id.toString()],
    }),
  });
  const createBody = await createRes.json();
  assert.equal(createRes.status, 201);
  assert.equal(createBody.data.gig.client.name, 'Rahul Client');
  assert.equal(createBody.data.gig.skills.length, 2);
  const gigId = createBody.data.gig._id;

  // Another client cannot edit or delete Rahul's gig
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}`, {
        method: 'PUT',
        headers: authHeader(client1Token),
        body: JSON.stringify({ title: 'Hijacked' }),
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );

  // Owner updates gig
  const updRes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}`, {
    method: 'PUT',
    headers: authHeader(client2Token),
    body: JSON.stringify({ budget: 950 }),
  });
  assert.equal(updRes.status, 200);
  assert.equal((await updRes.json()).data.gig.budget, 950);

  // Owner cancels and deletes gig
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    200
  );
  assert.equal((await fetch(`${baseUrl}/api/v1/gigs/${gigId}`)).status, 404);
});

test('Full end-to-end flow: concurrent bid acceptance, contract, milestones, auto-complete, and two-way reviews', async () => {
  // 1. Client2 posts gig
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      title: 'Full Lifecycle MERN API',
      description: 'Complete lifecycle test from gig post to mutual reviews.',
      budget: 1000,
    }),
  });
  const gigId = (await gigRes.json()).data.gig._id;

  // 2. Two freelancers place bids
  const bid1Res = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({
      amount: 900,
      deliveryDays: 8,
      proposal: 'Priya proposal with complete automated tests.',
    }),
  });
  const bid1Id = (await bid1Res.json()).data.bid._id;

  // Duplicate bid blocked (409)
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({
          amount: 850,
          deliveryDays: 7,
          proposal: 'Duplicate proposal attempt on same gig.',
        }),
      })
    ).status,
    409
  );

  const bid2Res = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer2Token),
    body: JSON.stringify({
      amount: 950,
      deliveryDays: 10,
      proposal: 'Karthik competing proposal on the same gig.',
    }),
  });
  const bid2Id = (await bid2Res.json()).data.bid._id;

  // Unauthorized client1 cannot view or accept bids on client2's gig
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bid1Id}/accept`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );

  // 3. Concurrent bid acceptance -> exactly ONE wins (200), rival gets 409
  const acceptResults = await Promise.all([
    fetch(`${baseUrl}/api/v1/bids/${bid1Id}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client2Token}` },
    }),
    fetch(`${baseUrl}/api/v1/bids/${bid2Id}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client2Token}` },
    }),
  ]);
  const statuses = acceptResults.map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 409]);

  const winnerBody = await acceptResults.find((r) => r.status === 200).json();
  const contractId = winnerBody.data.contract._id;
  const winnerToken =
    winnerBody.data.bid.freelancer._id === freelancer1Id ? freelancer1Token : freelancer2Token;

  assert.equal(await Contract.countDocuments({ gig: gigId }), 1);
  assert.equal(await Bid.countDocuments({ gig: gigId, status: 'accepted' }), 1);
  assert.equal(await Bid.countDocuments({ gig: gigId, status: 'rejected' }), 1);
  assert.equal((await Gig.findById(gigId)).status, 'in_progress');

  // 4. Create two milestones matching agreed amount
  const agreedAmount = winnerBody.data.contract.agreedAmount;
  const m1Amount = 400;
  const m2Amount = agreedAmount - m1Amount;

  const m1Id = (
    await (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
        method: 'POST',
        headers: authHeader(client2Token),
        body: JSON.stringify({ title: 'Schema & Auth', amount: m1Amount }),
      })
    ).json()
  ).data.milestone._id;

  const m2Id = (
    await (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
        method: 'POST',
        headers: authHeader(client2Token),
        body: JSON.stringify({ title: 'APIs & Testing', amount: m2Amount }),
      })
    ).json()
  ).data.milestone._id;

  // Milestone overflow rejected
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
        method: 'POST',
        headers: authHeader(client2Token),
        body: JSON.stringify({ title: 'Too Expensive', amount: 100 }),
      })
    ).status,
    409
  );

  // Review blocked while contract is active
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/reviews`, {
        method: 'POST',
        headers: authHeader(client2Token),
        body: JSON.stringify({ rating: 5, comment: 'Too early' }),
      })
    ).status,
    409
  );

  // 5. Submit, reject, resubmit, approve milestone 1; submit & approve milestone 2 -> auto-complete
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/submit`, {
        method: 'POST',
        headers: authHeader(winnerToken),
        body: JSON.stringify({ deliverablePath: 'https://example.com/m1-v1' }),
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/reject`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/submit`, {
        method: 'POST',
        headers: authHeader(winnerToken),
        body: JSON.stringify({ deliverablePath: 'https://example.com/m1-v2' }),
      })
    ).status,
    200
  );
  const app1 = await (
    await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/approve`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client2Token}` },
    })
  ).json();
  assert.equal(app1.data.contractAutoCompleted, false);
  assert.equal(app1.data.contract.progress.progressPercent, 50);

  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m2Id}/submit`, {
        method: 'POST',
        headers: authHeader(winnerToken),
        body: JSON.stringify({ deliverablePath: 'https://example.com/m2-final' }),
      })
    ).status,
    200
  );
  const app2 = await (
    await fetch(`${baseUrl}/api/v1/milestones/${m2Id}/approve`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client2Token}` },
    })
  ).json();
  assert.equal(app2.data.contractAutoCompleted, true);
  assert.equal(app2.data.contract.status, 'completed');
  assert.equal((await Gig.findById(gigId)).status, 'completed');

  // 6. Mutual reviews + duplicate rejection + update/delete
  const clientRevRes = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/reviews`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({ rating: 4, comment: 'Great work overall!' }),
  });
  assert.equal(clientRevRes.status, 201);
  const clientRevId = (await clientRevRes.json()).data.review._id;

  // Duplicate review rejected (409)
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/reviews`, {
        method: 'POST',
        headers: authHeader(client2Token),
        body: JSON.stringify({ rating: 5, comment: 'Duplicate' }),
      })
    ).status,
    409
  );

  // Freelancer reviews client
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/reviews`, {
        method: 'POST',
        headers: authHeader(winnerToken),
        body: JSON.stringify({ rating: 5, comment: 'Clear requirements and quick approval.' }),
      })
    ).status,
    201
  );

  // Reviewer updates own review
  const updRevRes = await fetch(`${baseUrl}/api/v1/reviews/${clientRevId}`, {
    method: 'PUT',
    headers: authHeader(client2Token),
    body: JSON.stringify({ rating: 5, comment: 'Flawless delivery!' }),
  });
  assert.equal(updRevRes.status, 200);
  assert.equal((await updRevRes.json()).data.review.rating, 5);

  // Non-owner cannot delete review
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reviews/${clientRevId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${winnerToken}` },
      })
    ).status,
    403
  );

  // Owner deletes review
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reviews/${clientRevId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    200
  );
});
