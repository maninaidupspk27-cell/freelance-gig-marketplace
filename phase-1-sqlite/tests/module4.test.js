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
let client2Token; // id=3 (Rahul, owns open gig #3)
let freelancer1Token; // id=4 (Priya)
let freelancer2Token; // id=5 (Karthik)
let freelancer3Token; // registered in setup for competing bid tests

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

  adminToken = jwt.sign({ id: 1, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  client1Token = jwt.sign({ id: 2, role: 'client' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  client2Token = jwt.sign({ id: 3, role: 'client' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  freelancer1Token = jwt.sign({ id: 4, role: 'freelancer' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
  freelancer2Token = jwt.sign({ id: 5, role: 'freelancer' }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });

  // Register a third freelancer for multi-bid competition & rollback tests.
  const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Neha Freelancer',
      email: 'neha.dev@example.com',
      password: 'Password123',
      role: 'freelancer',
      hourly_rate: 38,
    }),
  });
  const regBody = await regRes.json();
  assert.equal(regRes.status, 201);
  freelancer3Token = regBody.data.token;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await closeDb();
});

test('Freelancer submits, views, updates, withdraws, and deletes own pending bid', async () => {
  // Clients and admins cannot submit bids.
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/3/bids`, {
        method: 'POST',
        headers: authHeader(client1Token),
        body: JSON.stringify({
          amount: 450,
          delivery_days: 6,
          proposal: 'Clients should not be allowed to bid.',
        }),
      })
    ).status,
    403
  );

  // Validation checks
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/3/bids`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({
          amount: -100,
          delivery_days: 5,
          proposal: 'Invalid negative bid amount test.',
        }),
      })
    ).status,
    400
  );

  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/3/bids`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({
          amount: 400,
          delivery_days: 0,
          proposal: 'Invalid delivery days test proposal.',
        }),
      })
    ).status,
    400
  );

  // Valid bid on open gig #3 (owned by client2/Rahul)
  const createRes = await fetch(`${baseUrl}/api/v1/gigs/3/bids`, {
    method: 'POST',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({
      amount: 460,
      delivery_days: 8,
      proposal: 'I can deliver a tested portfolio API with clean Express modules.',
    }),
  });
  const createBody = await createRes.json();
  assert.equal(createRes.status, 201);
  assert.equal(createBody.data.bid.status, 'pending');
  assert.equal(createBody.data.bid.freelancer_name, 'Priya Freelancer');
  assert.equal(createBody.data.bid.freelancer_avg_rating, 5);
  const bidId = createBody.data.bid.id;

  // Duplicate bid by same freelancer on same gig blocked (409)
  const dupRes = await fetch(`${baseUrl}/api/v1/gigs/3/bids`, {
    method: 'POST',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({
      amount: 420,
      delivery_days: 5,
      proposal: 'Attempting duplicate bid on the same gig.',
    }),
  });
  assert.equal(dupRes.status, 409);

  // List own bids
  const myBidsRes = await fetch(`${baseUrl}/api/v1/bids/my?status=pending`, {
    headers: { Authorization: `Bearer ${freelancer1Token}` },
  });
  const myBidsBody = await myBidsRes.json();
  assert.equal(myBidsRes.status, 200);
  assert.ok(myBidsBody.data.bids.some((b) => b.id === bidId));

  // Another freelancer cannot view, update, withdraw, or delete Priya's bid
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}`, {
        headers: { Authorization: `Bearer ${freelancer2Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}`, {
        method: 'PUT',
        headers: authHeader(freelancer2Token),
        body: JSON.stringify({ amount: 300 }),
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}/withdraw`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${freelancer2Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${freelancer2Token}` },
      })
    ).status,
    403
  );

  // Cannot bypass status via PUT
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}`, {
        method: 'PUT',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ status: 'accepted' }),
      })
    ).status,
    400
  );

  // Owner freelancer updates pending bid
  const updateRes = await fetch(`${baseUrl}/api/v1/bids/${bidId}`, {
    method: 'PUT',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({ amount: 440, delivery_days: 6 }),
  });
  const updateBody = await updateRes.json();
  assert.equal(updateRes.status, 200);
  assert.equal(updateBody.data.bid.amount, 440);
  assert.equal(updateBody.data.bid.delivery_days, 6);

  // Owner freelancer withdraws bid
  const withdrawRes = await fetch(`${baseUrl}/api/v1/bids/${bidId}/withdraw`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${freelancer1Token}` },
  });
  assert.equal(withdrawRes.status, 200);
  assert.equal((await withdrawRes.json()).data.bid.status, 'withdrawn');

  // Cannot update or withdraw again
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}`, {
        method: 'PUT',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ amount: 400 }),
      })
    ).status,
    409
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}/withdraw`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${freelancer1Token}` },
      })
    ).status,
    409
  );

  // Owner freelancer deletes withdrawn bid
  const delRes = await fetch(`${baseUrl}/api/v1/bids/${bidId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${freelancer1Token}` },
  });
  assert.equal(delRes.status, 200);
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}`, {
        headers: { Authorization: `Bearer ${freelancer1Token}` },
      })
    ).status,
    404
  );
});

test('Bidding is blocked on completed, in_progress/contracted, and cancelled gigs', async () => {
  // Gig #1 is completed + contracted
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/1/bids`, {
        method: 'POST',
        headers: authHeader(freelancer3Token),
        body: JSON.stringify({
          amount: 500,
          delivery_days: 7,
          proposal: 'Should fail on completed gig.',
        }),
      })
    ).status,
    409
  );

  // Gig #2 is in_progress + contracted
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/2/bids`, {
        method: 'POST',
        headers: authHeader(freelancer3Token),
        body: JSON.stringify({
          amount: 900,
          delivery_days: 10,
          proposal: 'Should fail on in_progress gig.',
        }),
      })
    ).status,
    409
  );

  // Create and cancel a gig, then try bidding on it
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({
      title: 'Cancelled Test Gig',
      description: 'This gig will be cancelled to test bid blocking.',
      budget: 300,
    }),
  });
  const cancelledGigId = (await gigRes.json()).data.gig.id;

  await fetch(`${baseUrl}/api/v1/gigs/${cancelledGigId}/cancel`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${client1Token}` },
  });

  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/${cancelledGigId}/bids`, {
        method: 'POST',
        headers: authHeader(freelancer3Token),
        body: JSON.stringify({
          amount: 250,
          delivery_days: 4,
          proposal: 'Should fail on cancelled gig.',
        }),
      })
    ).status,
    409
  );
});

test('Client authorization protects gig bid viewing, rejection, and acceptance', async () => {
  // Client1 cannot view bids on Client2's gig #3
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/3/bids`, {
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );

  // Freelancers cannot list bids on a gig
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/3/bids`, {
        headers: { Authorization: `Bearer ${freelancer1Token}` },
      })
    ).status,
    403
  );

  // Owner client2 and admin can view bids on gig #3
  const ownerView = await fetch(`${baseUrl}/api/v1/gigs/3/bids`, {
    headers: { Authorization: `Bearer ${client2Token}` },
  });
  assert.equal(ownerView.status, 200);
  assert.equal((await ownerView.json()).data.bids.length, 1);

  const adminView = await fetch(`${baseUrl}/api/v1/bids?gigId=3`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminView.status, 200);
  assert.equal((await adminView.json()).data.bids.length, 1);

  // Client1 cannot accept or reject seeded bid #4 (belongs to client2's gig #3)
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/4/accept`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/4/reject`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );

  // Owner rejects a competing bid on a fresh gig
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      title: 'Rejection Flow Gig',
      description: 'Testing single bid rejection by the gig owner client.',
      budget: 600,
    }),
  });
  const gigId = (await gigRes.json()).data.gig.id;

  const bidRes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({
      amount: 550,
      delivery_days: 7,
      proposal: 'Proposal that will be explicitly rejected by the client.',
    }),
  });
  const bidId = (await bidRes.json()).data.bid.id;

  const rejectRes = await fetch(`${baseUrl}/api/v1/bids/${bidId}/reject`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${client2Token}` },
  });
  assert.equal(rejectRes.status, 200);
  assert.equal((await rejectRes.json()).data.bid.status, 'rejected');

  // Cannot accept or reject an already rejected bid
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}/accept`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    409
  );
});

test('Transaction rolls back completely if contract creation fails during bid acceptance', async () => {
  const db = getDb();

  // Create a fresh open gig owned by client1 with two competing bids.
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({
      title: 'Rollback Safety Gig',
      description: 'Ensures partial writes revert if contract insert fails.',
      budget: 700,
    }),
  });
  const gigId = (await gigRes.json()).data.gig.id;

  const bidARes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({
      amount: 650,
      delivery_days: 6,
      proposal: 'First proposal for rollback test scenario.',
    }),
  });
  const bidAId = (await bidARes.json()).data.bid.id;

  const bidBRes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer2Token),
    body: JSON.stringify({
      amount: 680,
      delivery_days: 8,
      proposal: 'Second competing proposal for rollback test scenario.',
    }),
  });
  const bidBId = (await bidBRes.json()).data.bid.id;

  // Inject a temporary SQLite trigger that aborts contract insertion for this gig.
  await db.exec(`
    CREATE TRIGGER temp_fail_contract_insert
    BEFORE INSERT ON contracts
    WHEN NEW.gig_id = ${gigId}
    BEGIN
      SELECT RAISE(ABORT, 'Simulated contract insert failure');
    END;
  `);

  try {
    const failRes = await fetch(`${baseUrl}/api/v1/bids/${bidAId}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client1Token}` },
    });
    // SQLite RAISE(ABORT, ...) reports SQLITE_CONSTRAINT, mapped to 400 by error.middleware.js.
    assert.equal(failRes.status, 400);

    // Verify NOTHING persisted: gig stays open, both bids stay pending, no contract exists.
    const gigAfter = await db.get('SELECT status FROM gigs WHERE id = ?', [gigId]);
    const bidAAfter = await db.get('SELECT status FROM bids WHERE id = ?', [bidAId]);
    const bidBAfter = await db.get('SELECT status FROM bids WHERE id = ?', [bidBId]);
    const contractAfter = await db.get('SELECT id FROM contracts WHERE gig_id = ?', [gigId]);

    assert.equal(gigAfter.status, 'open');
    assert.equal(bidAAfter.status, 'pending');
    assert.equal(bidBAfter.status, 'pending');
    assert.equal(contractAfter, undefined);
  } finally {
    await db.exec('DROP TRIGGER IF EXISTS temp_fail_contract_insert;');
  }
});

test('Concurrent bid acceptance allows exactly ONE winner, rejects rivals, and creates ONE contract', async () => {
  const db = getDb();

  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({
      title: 'Concurrent Bid Race Gig',
      description: 'Testing atomic bid acceptance with simultaneous requests.',
      budget: 1000,
    }),
  });
  const gigId = (await gigRes.json()).data.gig.id;

  const bid1Id = (
    await (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({
          amount: 900,
          delivery_days: 7,
          proposal: 'Freelancer 1 competing bid for concurrent test.',
        }),
      })
    ).json()
  ).data.bid.id;

  const bid2Id = (
    await (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
        method: 'POST',
        headers: authHeader(freelancer2Token),
        body: JSON.stringify({
          amount: 920,
          delivery_days: 9,
          proposal: 'Freelancer 2 competing bid for concurrent test.',
        }),
      })
    ).json()
  ).data.bid.id;

  const bid3Id = (
    await (
      await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
        method: 'POST',
        headers: authHeader(freelancer3Token),
        body: JSON.stringify({
          amount: 880,
          delivery_days: 6,
          proposal: 'Freelancer 3 competing bid for concurrent test.',
        }),
      })
    ).json()
  ).data.bid.id;

  // Fire all three acceptance calls concurrently.
  const responses = await Promise.all([
    fetch(`${baseUrl}/api/v1/bids/${bid1Id}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client1Token}` },
    }),
    fetch(`${baseUrl}/api/v1/bids/${bid2Id}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client1Token}` },
    }),
    fetch(`${baseUrl}/api/v1/bids/${bid3Id}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client1Token}` },
    }),
  ]);

  const statuses = responses.map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 409, 409]);

  const winnerBody = await responses.find((r) => r.status === 200).json();
  assert.equal(winnerBody.data.contract.gig_id, gigId);
  assert.equal(winnerBody.data.contract.status, 'active');
  assert.equal(winnerBody.data.rejected_competing_bids, 2);

  // Confirm DB state directly: 1 contract, 1 accepted bid, 2 rejected bids, gig is in_progress.
  const contracts = await db.all('SELECT * FROM contracts WHERE gig_id = ?', [gigId]);
  assert.equal(contracts.length, 1);

  const accepted = await db.all(
    `SELECT id FROM bids WHERE gig_id = ? AND status = 'accepted'`,
    [gigId]
  );
  const rejected = await db.all(
    `SELECT id FROM bids WHERE gig_id = ? AND status = 'rejected'`,
    [gigId]
  );
  const gigRow = await db.get('SELECT status FROM gigs WHERE id = ?', [gigId]);

  assert.equal(accepted.length, 1);
  assert.equal(rejected.length, 2);
  assert.equal(gigRow.status, 'in_progress');
  assert.equal(contracts[0].bid_id, accepted[0].id);

  // Accepted bid cannot be deleted even by admin (409).
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/bids/${accepted[0].id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).status,
    409
  );
});
