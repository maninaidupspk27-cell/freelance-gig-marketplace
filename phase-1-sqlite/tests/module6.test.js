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
let adminToken; // id=1
let client1Token; // id=2 (Ananya)
let client2Token; // id=3 (Rahul)
let freelancer1Token; // id=4 (Priya)
let freelancer2Token; // id=5 (Karthik)

function authHeader(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function createCompletedContract(clientToken, freelancerToken, title) {
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(clientToken),
    body: JSON.stringify({
      title,
      description: 'Gig created to test review submission after completion.',
      budget: 500,
    }),
  });
  const gigId = (await gigRes.json()).data.gig.id;

  const bidRes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancerToken),
    body: JSON.stringify({
      amount: 500,
      delivery_days: 5,
      proposal: 'Ready to complete this gig quickly and cleanly.',
    }),
  });
  const bidId = (await bidRes.json()).data.bid.id;

  const acceptRes = await fetch(`${baseUrl}/api/v1/bids/${bidId}/accept`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${clientToken}` },
  });
  assert.equal(acceptRes.status, 200);
  const acceptBody = await acceptRes.json();
  const contractId = acceptBody.data.contract.id;
  assert.equal(acceptBody.data.contract.status, 'active');

  // Follow the real milestone workflow before completion so approved work exists.
  const milestoneRes = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
    method: 'POST',
    headers: authHeader(clientToken),
    body: JSON.stringify({ title: 'Final Deliverable', amount: 500 }),
  });
  assert.equal(milestoneRes.status, 201);
  const milestoneId = (await milestoneRes.json()).data.milestone.id;

  const submitRes = await fetch(`${baseUrl}/api/v1/milestones/${milestoneId}/submit`, {
    method: 'POST',
    headers: authHeader(freelancerToken),
    body: JSON.stringify({ deliverable_path: 'https://example.com/delivered-work' }),
  });
  assert.equal(submitRes.status, 200);

  const approveRes = await fetch(`${baseUrl}/api/v1/milestones/${milestoneId}/approve`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${clientToken}` },
  });
  assert.equal(approveRes.status, 200);
  assert.equal((await approveRes.json()).data.contract.status, 'completed');
  return contractId;
}

test.before(async () => {
  const db = await connectDb(':memory:');
  await seedDatabase(db);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  adminToken = jwt.sign({ id: 1, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  client1Token = jwt.sign({ id: 2, role: 'client' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  client2Token = jwt.sign({ id: 3, role: 'client' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  freelancer1Token = jwt.sign({ id: 4, role: 'freelancer' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
  freelancer2Token = jwt.sign({ id: 5, role: 'freelancer' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await closeDb();
});

test('Reviews are blocked on active/incomplete contracts and for non-participants', async () => {
  // Unauthenticated blocked
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/1/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: 5, comment: 'Unauth review' }),
      })
    ).status,
    401
  );

  // Contract #2 is still active -> both participants blocked with 409
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2/reviews`, {
        method: 'POST',
        headers: authHeader(client1Token),
        body: JSON.stringify({ rating: 5, comment: 'Too early!' }),
      })
    ).status,
    409
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2/reviews`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ rating: 4, comment: 'Too early too!' }),
      })
    ).status,
    409
  );

  // Non-participant (client2, freelancer2, admin) cannot submit a review on completed contract #1
  for (const token of [client2Token, freelancer2Token, adminToken]) {
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/contracts/1/reviews`, {
          method: 'POST',
          headers: authHeader(token),
          body: JSON.stringify({ rating: 5, comment: 'Not my contract' }),
        })
      ).status,
      403
    );
  }

  // Non-participant cannot list reviews on private contract route
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/1/reviews`, {
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    403
  );
});

test('Duplicate reviews and invalid ratings (0, 6, 3.5, string) are rejected', async () => {
  // Seeded contract #1 already has reviews from client #2 and freelancer #4
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/1/reviews`, {
        method: 'POST',
        headers: authHeader(client1Token),
        body: JSON.stringify({ rating: 4, comment: 'Duplicate attempt' }),
      })
    ).status,
    409
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/1/reviews`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ rating: 5, comment: 'Duplicate attempt' }),
      })
    ).status,
    409
  );

  const contractId = await createCompletedContract(
    client2Token,
    freelancer2Token,
    'Invalid Rating Validation Gig'
  );

  for (const badRating of [0, 6, -1, 3.5, 'five', null, undefined]) {
    const res = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/reviews`, {
      method: 'POST',
      headers: authHeader(client2Token),
      body: JSON.stringify({ rating: badRating, comment: 'Bad rating test' }),
    });
    assert.equal(res.status, 400);
  }
});

test('Both client and freelancer can review after completion, with accurate averages and breakdown', async () => {
  const contractId = await createCompletedContract(
    client2Token,
    freelancer1Token,
    'Two-Way Review Gig'
  );

  // Client2 reviews Freelancer1 (id=4, already has one seeded 5-star review) with 3 stars -> avg = 4
  const clientReviewRes = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/reviews`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      rating: 3,
      comment: 'Solid delivery, minor revisions needed.',
    }),
  });
  const clientReviewBody = await clientReviewRes.json();
  assert.equal(clientReviewRes.status, 201);
  assert.equal(clientReviewBody.data.review.reviewer_id, 3);
  assert.equal(clientReviewBody.data.review.reviewee_id, 4);
  assert.equal(clientReviewBody.data.rating_summary.total_reviews, 2);
  assert.equal(clientReviewBody.data.rating_summary.avg_rating, 4);
  assert.equal(clientReviewBody.data.rating_summary.rating_breakdown[5], 1);
  assert.equal(clientReviewBody.data.rating_summary.rating_breakdown[3], 1);

  // Freelancer1 reviews Client2 (id=3) with 4 stars
  const freelancerReviewRes = await fetch(
    `${baseUrl}/api/v1/contracts/${contractId}/reviews`,
    {
      method: 'POST',
      headers: authHeader(freelancer1Token),
      body: JSON.stringify({
        rating: 4,
        comment: 'Clear scope and respectful communication.',
      }),
    }
  );
  const freelancerReviewBody = await freelancerReviewRes.json();
  assert.equal(freelancerReviewRes.status, 201);
  assert.equal(freelancerReviewBody.data.review.reviewer_id, 4);
  assert.equal(freelancerReviewBody.data.review.reviewee_id, 3);
  assert.equal(freelancerReviewBody.data.rating_summary.total_reviews, 1);
  assert.equal(freelancerReviewBody.data.rating_summary.avg_rating, 4);

  // List reviews for contract #contractId (party & admin allowed)
  const contractReviewsRes = await fetch(
    `${baseUrl}/api/v1/contracts/${contractId}/reviews`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(contractReviewsRes.status, 200);
  assert.equal((await contractReviewsRes.json()).data.reviews.length, 2);
});

test('Public review listing supports filtering, sorting, pagination, and ownership edits/deletes', async () => {
  // User #4 (Priya) has 2 reviews: 5-star and 3-star
  const pageRes = await fetch(
    `${baseUrl}/api/v1/users/4/reviews?page=1&limit=1&sort=lowest`
  );
  const pageBody = await pageRes.json();
  assert.equal(pageRes.status, 200);
  assert.equal(pageBody.data.user.id, 4);
  assert.equal(pageBody.data.rating_summary.avg_rating, 4);
  assert.equal(pageBody.data.reviews.length, 1);
  assert.equal(pageBody.data.reviews[0].rating, 3);
  assert.equal(pageBody.data.pagination.total, 2);
  assert.equal(pageBody.data.pagination.hasNextPage, true);
  const review3StarId = pageBody.data.reviews[0].id;

  // Rating filter
  const filteredRes = await fetch(`${baseUrl}/api/v1/users/4/reviews?minRating=4`);
  const filteredBody = await filteredRes.json();
  assert.equal(filteredRes.status, 200);
  assert.equal(filteredBody.data.reviews.length, 1);
  assert.equal(filteredBody.data.reviews[0].rating, 5);

  // Unknown user returns 404
  assert.equal((await fetch(`${baseUrl}/api/v1/users/99999/reviews`)).status, 404);

  // Bad query parameters rejected
  assert.equal(
    (await fetch(`${baseUrl}/api/v1/reviews?minRating=5&maxRating=2`)).status,
    400
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/v1/reviews?sort=rating;DROP TABLE reviews;--`)).status,
    400
  );

  // Public global list & single review read
  const allRes = await fetch(`${baseUrl}/api/v1/reviews?page=1&limit=10`);
  assert.equal(allRes.status, 200);
  assert.ok((await allRes.json()).data.reviews.length >= 4);

  const singleRes = await fetch(`${baseUrl}/api/v1/reviews/${review3StarId}`);
  assert.equal(singleRes.status, 200);
  assert.equal((await singleRes.json()).data.review.id, review3StarId);

  // Non-owner cannot edit or delete someone else's review
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reviews/${review3StarId}`, {
        method: 'PUT',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ rating: 5 }),
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reviews/${review3StarId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );

  // Reviewer owner (client2) updates rating from 3 -> 4 (avg for Priya becomes 4.5)
  const updateRes = await fetch(`${baseUrl}/api/v1/reviews/${review3StarId}`, {
    method: 'PUT',
    headers: authHeader(client2Token),
    body: JSON.stringify({ rating: 4, comment: 'Updated after final handover.' }),
  });
  const updateBody = await updateRes.json();
  assert.equal(updateRes.status, 200);
  assert.equal(updateBody.data.review.rating, 4);
  assert.equal(updateBody.data.rating_summary.avg_rating, 4.5);

  // Admin deletes review -> Priya avg returns to 5
  const delRes = await fetch(`${baseUrl}/api/v1/reviews/${review3StarId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const delBody = await delRes.json();
  assert.equal(delRes.status, 200);
  assert.equal(delBody.data.rating_summary.total_reviews, 1);
  assert.equal(delBody.data.rating_summary.avg_rating, 5);
});

test('Reviews are blocked on a legacy completed contract with zero approved milestones', async () => {
  const db = getDb();
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      title: 'Legacy No-Milestone Completed Gig',
      description: 'Simulates an old completed contract with zero approved work.',
      budget: 450,
    }),
  });
  const gigId = (await gigRes.json()).data.gig.id;

  const bidRes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer2Token),
    body: JSON.stringify({
      amount: 450,
      delivery_days: 4,
      proposal: 'Testing review guard on contracts without approved milestones.',
    }),
  });
  const bidId = (await bidRes.json()).data.bid.id;

  const contractId = (
    await (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}/accept`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).json()
  ).data.contract.id;

  // Simulate legacy record already marked completed without milestones (test in-memory DB only).
  await db.run(
    `UPDATE contracts SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [contractId]
  );

  const reviewRes = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/reviews`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({ rating: 5, comment: 'Should be blocked without approved work' }),
  });
  assert.equal(reviewRes.status, 409);
});
