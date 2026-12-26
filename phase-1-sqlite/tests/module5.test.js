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
let client1Token; // id=2 (Ananya — party to seeded contracts #1 and #2)
let client2Token; // id=3 (Rahul — unrelated to seeded contracts #1 and #2)
let freelancer1Token; // id=4 (Priya — party to seeded contracts #1 and #2)
let freelancer2Token; // id=5 (Karthik — unrelated to seeded contracts #1 and #2)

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
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await closeDb();
});

test('Contracts enforce party/admin visibility and milestone progress summaries', async () => {
  // Unauthenticated rejected
  assert.equal((await fetch(`${baseUrl}/api/v1/contracts`)).status, 401);

  // Client1 and Freelancer1 see seeded contracts #1 & #2
  const c1Res = await fetch(`${baseUrl}/api/v1/contracts`, {
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  const c1Body = await c1Res.json();
  assert.equal(c1Res.status, 200);
  assert.equal(c1Body.data.contracts.length, 2);

  const f1Res = await fetch(`${baseUrl}/api/v1/contracts?status=active`, {
    headers: { Authorization: `Bearer ${freelancer1Token}` },
  });
  const f1Body = await f1Res.json();
  assert.equal(f1Res.status, 200);
  assert.equal(f1Body.data.contracts.length, 1);
  assert.equal(f1Body.data.contracts[0].id, 2);
  assert.equal(f1Body.data.contracts[0].progress_percent, 50);

  // Unrelated client2 & freelancer2 see 0 contracts and get 403 on contract #2
  const c2List = await (
    await fetch(`${baseUrl}/api/v1/contracts`, {
      headers: { Authorization: `Bearer ${client2Token}` },
    })
  ).json();
  assert.equal(c2List.data.contracts.length, 0);

  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2`, {
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2`, {
        headers: { Authorization: `Bearer ${freelancer2Token}` },
      })
    ).status,
    403
  );

  // Contract #2 detail includes milestones list for party or admin
  const detailRes = await fetch(`${baseUrl}/api/v1/contracts/2`, {
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  const detailBody = await detailRes.json();
  assert.equal(detailRes.status, 200);
  assert.equal(detailBody.data.contract.milestones.length, 2);
  assert.equal(detailBody.data.contract.allocated_amount, 1150);
  assert.equal(detailBody.data.contract.approved_amount, 600);
});

test('Contract status transitions and CRUD rules prevent invalid changes', async () => {
  // Non-admin cannot call direct POST /contracts
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts`, {
        method: 'POST',
        headers: authHeader(client1Token),
        body: JSON.stringify({ bid_id: 4 }),
      })
    ).status,
    403
  );

  // Cannot lower agreed_amount below already allocated milestones ($1150 on contract #2)
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2`, {
        method: 'PUT',
        headers: authHeader(client1Token),
        body: JSON.stringify({ agreed_amount: 1000 }),
      })
    ).status,
    409
  );

  // Cannot pass status to PUT /contracts/:id
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2`, {
        method: 'PUT',
        headers: authHeader(client1Token),
        body: JSON.stringify({ status: 'completed' }),
      })
    ).status,
    400
  );

  // Freelancer cannot manually complete or cancel a contract
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2/status`, {
        method: 'PATCH',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ status: 'completed' }),
      })
    ).status,
    403
  );

  // Cannot complete contract #2 while milestone #4 is still pending
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2/status`, {
        method: 'PATCH',
        headers: authHeader(client1Token),
        body: JSON.stringify({ status: 'completed' }),
      })
    ).status,
    409
  );

  // Cannot cancel contract #2 because milestone #3 is already approved
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2/status`, {
        method: 'PATCH',
        headers: authHeader(client1Token),
        body: JSON.stringify({ status: 'cancelled' }),
      })
    ).status,
    409
  );

  // Cannot reopen completed contract #1
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/1/status`, {
        method: 'PATCH',
        headers: authHeader(adminToken),
        body: JSON.stringify({ status: 'cancelled' }),
      })
    ).status,
    409
  );

  // Admin cannot delete completed contract #1 or contract #2 with approved milestones
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/1`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).status,
    409
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).status,
    409
  );
});

test('Full milestone CRUD, deliverable reject/resubmit, approve, and auto-complete flow', async () => {
  const db = getDb();

  // Create fresh gig + bid + accept bid -> active contract
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      title: 'Milestone Workflow API',
      description: 'End-to-end milestone creation, submission, rejection, and approval.',
      budget: 1000,
    }),
  });
  const gigId = (await gigRes.json()).data.gig.id;

  const bidRes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer2Token),
    body: JSON.stringify({
      amount: 1000,
      delivery_days: 10,
      proposal: 'I will deliver this in two well-tested milestones.',
    }),
  });
  const bidId = (await bidRes.json()).data.bid.id;

  const acceptRes = await fetch(`${baseUrl}/api/v1/bids/${bidId}/accept`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${client2Token}` },
  });
  const contractId = (await acceptRes.json()).data.contract.id;

  // Freelancer cannot create milestones
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
        method: 'POST',
        headers: authHeader(freelancer2Token),
        body: JSON.stringify({ title: 'Unauthorized Milestone', amount: 200 }),
      })
    ).status,
    403
  );

  // Unrelated client1 cannot create milestone on client2's contract
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
        method: 'POST',
        headers: authHeader(client1Token),
        body: JSON.stringify({ title: 'Wrong Client Milestone', amount: 200 }),
      })
    ).status,
    403
  );

  // Client2 creates milestone 1 ($400) and milestone 2 ($600)
  const m1Res = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      title: 'API Design',
      description: 'Routes, schema, and auth',
      amount: 400,
      due_date: '2027-02-01',
    }),
  });
  assert.equal(m1Res.status, 201);
  const m1Id = (await m1Res.json()).data.milestone.id;

  const m2Res = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      title: 'Testing & Delivery',
      amount: 600,
      due_date: '2027-02-10',
    }),
  });
  assert.equal(m2Res.status, 201);
  const m2Id = (await m2Res.json()).data.milestone.id;

  // Milestone exceeding agreed_amount ($1000) rejected
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
        method: 'POST',
        headers: authHeader(client2Token),
        body: JSON.stringify({ title: 'Overflow Milestone', amount: 100 }),
      })
    ).status,
    409
  );

  // Create & delete a temporary contract agreed_amount bump to test milestone update/delete
  const bumpRes = await fetch(`${baseUrl}/api/v1/contracts/${contractId}`, {
    method: 'PUT',
    headers: authHeader(client2Token),
    body: JSON.stringify({ agreed_amount: 1200 }),
  });
  assert.equal(bumpRes.status, 200);

  const mTempRes = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({ title: 'Temp Milestone', amount: 200 }),
  });
  const mTempId = (await mTempRes.json()).data.milestone.id;

  const mUpdateRes = await fetch(`${baseUrl}/api/v1/milestones/${mTempId}`, {
    method: 'PUT',
    headers: authHeader(client2Token),
    body: JSON.stringify({ title: 'Temp Milestone Updated', amount: 150 }),
  });
  assert.equal(mUpdateRes.status, 200);
  assert.equal((await mUpdateRes.json()).data.milestone.title, 'Temp Milestone Updated');

  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${mTempId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    200
  );

  // Unassigned freelancer1 cannot submit deliverable on freelancer2's milestone
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/submit`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ deliverable_path: 'deliverables/wrong-user.zip' }),
      })
    ).status,
    403
  );

  // Client cannot approve a pending milestone before submission
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/approve`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    409
  );

  // Freelancer2 submits milestone 1, client rejects, freelancer2 resubmits, client approves
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/submit`, {
        method: 'POST',
        headers: authHeader(freelancer2Token),
        body: JSON.stringify({ deliverable_path: 'https://example.com/pr-1' }),
      })
    ).status,
    200
  );

  // Submitted milestone cannot be deleted
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m1Id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    409
  );

  const rejectRes = await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/reject`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${client2Token}` },
  });
  assert.equal(rejectRes.status, 200);
  assert.equal((await rejectRes.json()).data.milestone.status, 'rejected');

  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/submit`, {
        method: 'POST',
        headers: authHeader(freelancer2Token),
        body: JSON.stringify({ deliverable_path: 'https://example.com/pr-1-fixed' }),
      })
    ).status,
    200
  );

  const approve1Res = await fetch(`${baseUrl}/api/v1/milestones/${m1Id}/approve`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${client2Token}` },
  });
  const approve1Body = await approve1Res.json();
  assert.equal(approve1Res.status, 200);
  assert.equal(approve1Body.data.milestone.status, 'approved');
  assert.ok(approve1Body.data.milestone.approved_at);
  assert.equal(approve1Body.data.contract_auto_completed, false);
  assert.equal(approve1Body.data.contract.progress_percent, 50);

  // Submit & approve final milestone #2 -> contract AND gig auto-complete
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${m2Id}/submit`, {
        method: 'POST',
        headers: authHeader(freelancer2Token),
        body: JSON.stringify({ deliverable_path: 'https://example.com/pr-2-final' }),
      })
    ).status,
    200
  );

  const approve2Res = await fetch(`${baseUrl}/api/v1/milestones/${m2Id}/approve`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${client2Token}` },
  });
  const approve2Body = await approve2Res.json();
  assert.equal(approve2Res.status, 200);
  assert.equal(approve2Body.data.contract_auto_completed, true);
  assert.equal(approve2Body.data.contract.status, 'completed');
  assert.ok(approve2Body.data.contract.completed_at);
  assert.equal(approve2Body.data.contract.progress_percent, 100);

  const gigRow = await db.get('SELECT status FROM gigs WHERE id = ?', [gigId]);
  assert.equal(gigRow.status, 'completed');
});

test('Milestone approval rolls back if contract auto-completion fails', async () => {
  const db = getDb();

  // Create fresh gig + bid + accept -> contract with 1 milestone
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client1Token),
    body: JSON.stringify({
      title: 'Rollback Milestone Gig',
      description: 'Testing rollback when auto-completing contract fails.',
      budget: 500,
    }),
  });
  const gigId = (await gigRes.json()).data.gig.id;

  const bidRes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer1Token),
    body: JSON.stringify({
      amount: 500,
      delivery_days: 5,
      proposal: 'Single milestone rollback test proposal.',
    }),
  });
  const bidId = (await bidRes.json()).data.bid.id;

  const contractId = (
    await (
      await fetch(`${baseUrl}/api/v1/bids/${bidId}/accept`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).json()
  ).data.contract.id;

  const milestoneId = (
    await (
      await fetch(`${baseUrl}/api/v1/contracts/${contractId}/milestones`, {
        method: 'POST',
        headers: authHeader(client1Token),
        body: JSON.stringify({ title: 'Only Milestone', amount: 500 }),
      })
    ).json()
  ).data.milestone.id;

  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/${milestoneId}/submit`, {
        method: 'POST',
        headers: authHeader(freelancer1Token),
        body: JSON.stringify({ deliverable_path: 'https://example.com/rollback-test' }),
      })
    ).status,
    200
  );

  // Force contract completion to fail inside SQLite trigger
  await db.exec(`
    CREATE TRIGGER temp_fail_contract_complete
    BEFORE UPDATE OF status ON contracts
    WHEN NEW.id = ${contractId} AND NEW.status = 'completed'
    BEGIN
      SELECT RAISE(ABORT, 'Simulated contract completion failure');
    END;
  `);

  try {
    const failRes = await fetch(`${baseUrl}/api/v1/milestones/${milestoneId}/approve`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client1Token}` },
    });
    assert.equal(failRes.status, 400);

    const milestoneAfter = await db.get('SELECT status, approved_at FROM milestones WHERE id = ?', [
      milestoneId,
    ]);
    const contractAfter = await db.get('SELECT status FROM contracts WHERE id = ?', [contractId]);
    const gigAfter = await db.get('SELECT status FROM gigs WHERE id = ?', [gigId]);

    assert.equal(milestoneAfter.status, 'submitted');
    assert.equal(milestoneAfter.approved_at, null);
    assert.equal(contractAfter.status, 'active');
    assert.equal(gigAfter.status, 'in_progress');
  } finally {
    await db.exec('DROP TRIGGER IF EXISTS temp_fail_contract_complete;');
  }
});

test('Admin can create and delete a fresh active contract without approved milestones', async () => {
  // Seeded bid #4 is pending on open gig #3.
  const createRes = await fetch(`${baseUrl}/api/v1/contracts`, {
    method: 'POST',
    headers: authHeader(adminToken),
    body: JSON.stringify({ bid_id: 4 }),
  });
  const createBody = await createRes.json();
  assert.equal(createRes.status, 201);
  const newContractId = createBody.data.contract.id;
  assert.equal(createBody.data.contract.status, 'active');

  // Admin cancels? Test delete directly to verify reopening gig #3 & bid #4.
  const delRes = await fetch(`${baseUrl}/api/v1/contracts/${newContractId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delRes.status, 200);

  const db = getDb();
  const gig3 = await db.get('SELECT status FROM gigs WHERE id = 3');
  const bid4 = await db.get('SELECT status FROM bids WHERE id = 4');
  assert.equal(gig3.status, 'open');
  assert.equal(bid4.status, 'pending');
});

test('Active contract with zero milestones cannot be marked completed prematurely', async () => {
  const gigRes = await fetch(`${baseUrl}/api/v1/gigs`, {
    method: 'POST',
    headers: authHeader(client2Token),
    body: JSON.stringify({
      title: 'Zero Milestone Guard Gig',
      description: 'Ensures contracts cannot be completed without approved milestones.',
      budget: 600,
    }),
  });
  const gigId = (await gigRes.json()).data.gig.id;

  const bidRes = await fetch(`${baseUrl}/api/v1/gigs/${gigId}/bids`, {
    method: 'POST',
    headers: authHeader(freelancer2Token),
    body: JSON.stringify({
      amount: 600,
      delivery_days: 7,
      proposal: 'Testing zero-milestone completion guard cleanly.',
    }),
  });
  const bidId = (await bidRes.json()).data.bid.id;

  const acceptBody = await (
    await fetch(`${baseUrl}/api/v1/bids/${bidId}/accept`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${client2Token}` },
    })
  ).json();

  // Bid acceptance MUST leave contract active and gig in_progress.
  assert.equal(acceptBody.data.contract.status, 'active');
  assert.equal(acceptBody.data.contract.completed_at, null);
  assert.equal(acceptBody.data.bid.gig_status, 'in_progress');

  const contractId = acceptBody.data.contract.id;

  // Completing with 0 milestones MUST be blocked with 409.
  const completeRes = await fetch(`${baseUrl}/api/v1/contracts/${contractId}/status`, {
    method: 'PATCH',
    headers: authHeader(client2Token),
    body: JSON.stringify({ status: 'completed' }),
  });
  assert.equal(completeRes.status, 409);

  // Confirm DB stayed active / in_progress.
  const db = getDb();
  assert.equal((await db.get('SELECT status FROM contracts WHERE id = ?', [contractId])).status, 'active');
  assert.equal((await db.get('SELECT status FROM gigs WHERE id = ?', [gigId])).status, 'in_progress');
});
