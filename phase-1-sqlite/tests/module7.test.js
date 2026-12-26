const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const tempUploadDir = path.join(os.tmpdir(), `lg7-uploads-${crypto.randomUUID()}`);

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.UPLOAD_DIR = tempUploadDir;

const app = require('../src/app');
const { connectDb, getDb, closeDb } = require('../src/config/database');
const { seedDatabase } = require('../src/db/seed');
const {
  resolveSafeFilePath,
  generateSafeFilename,
  validateFileExtensionAndMime,
} = require('../src/utils/file.util');
const { escapeCsvValue } = require('../src/utils/csvStream.util');

let server;
let baseUrl;
let adminToken; // id=1
let client1Token; // id=2 (Ananya — contract #2 client, gig #2 owner)
let client2Token; // id=3 (Rahul — unrelated to contract #2)
let freelancer1Token; // id=4 (Priya — contract #2 freelancer)
let freelancer2Token; // id=5 (Karthik — unrelated to contract #2)

function buildFileForm(filename, content, mimeType) {
  const form = new FormData();
  const blob = new Blob([content], { type: mimeType });
  form.append('file', blob, filename);
  return form;
}

test.before(async () => {
  await fs.mkdir(tempUploadDir, { recursive: true });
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
  await fs.rm(tempUploadDir, { recursive: true, force: true });
});

test('File utility blocks path traversal, bad extensions, bad MIME types, and creates UUID names', () => {
  assert.throws(() => resolveSafeFilePath(tempUploadDir, '../secret.txt'), /Invalid file path/);
  assert.throws(() => resolveSafeFilePath(tempUploadDir, '..\\secret.txt'), /Invalid file path/);
  assert.throws(() => resolveSafeFilePath(tempUploadDir, '/etc/passwd'), /Invalid file path/);
  assert.throws(() => resolveSafeFilePath(tempUploadDir, 'a/b.txt'), /Invalid file path/);
  assert.throws(() => resolveSafeFilePath(tempUploadDir, 'bad\0name.txt'), /Invalid file path/);

  assert.throws(() => validateFileExtensionAndMime('malware.exe', 'application/octet-stream'));
  assert.throws(() => validateFileExtensionAndMime('../evil.pdf', 'application/pdf'));
  assert.throws(() => validateFileExtensionAndMime('notes.txt', 'application/x-msdownload'));

  const generated = generateSafeFilename('My Project Report.pdf', 'milestone-4');
  assert.match(generated, /^milestone-4-[0-9a-f-]{36}\.pdf$/);
});

test('CSV escaping neutralizes commas, quotes, newlines, and formula injection', () => {
  assert.equal(escapeCsvValue('Hello, "World"'), '"Hello, ""World"""');
  assert.equal(escapeCsvValue('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvValue('+12345'), "'+12345");
  assert.equal(escapeCsvValue('@evil()'), "'@evil()");
  assert.equal(escapeCsvValue(null), '');
});

test('Milestone deliverable upload validates type/size/permissions, downloads securely, and cleans up', async () => {
  // Seeded milestone #4 belongs to active contract #2 (client=2, freelancer=4).

  // Unassigned freelancer2 and client1 cannot upload deliverable
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${freelancer2Token}` },
        body: buildFileForm('spec.txt', 'wrong freelancer', 'text/plain'),
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${client1Token}` },
        body: buildFileForm('spec.txt', 'client cannot upload', 'text/plain'),
      })
    ).status,
    403
  );

  // Disallowed file type rejected
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${freelancer1Token}` },
        body: buildFileForm('script.exe', 'MZfake', 'application/octet-stream'),
      })
    ).status,
    400
  );

  // Oversized file (> 5 MB) rejected with 413
  const bigBuffer = Buffer.alloc(5 * 1024 * 1024 + 1024, 'a');
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${freelancer1Token}` },
        body: buildFileForm('huge.txt', bigBuffer, 'text/plain'),
      })
    ).status,
    413
  );

  // Valid deliverable upload
  const fileContent = 'LG-7 Deliverable: Milestone 4 completed successfully.';
  const uploadRes = await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${freelancer1Token}` },
    body: buildFileForm('milestone-notes.txt', fileContent, 'text/plain'),
  });
  const uploadBody = await uploadRes.json();
  assert.equal(uploadRes.status, 200);
  assert.equal(uploadBody.data.milestone.status, 'submitted');
  assert.match(uploadBody.data.file.filename, /^milestone-4-[0-9a-f-]{36}\.txt$/);
  // Ensure server disk path is never exposed
  assert.equal(uploadBody.data.file.filename.includes(tempUploadDir), false);

  const storedFilename = uploadBody.data.file.filename;

  // Unauthorized users blocked from downloading deliverable or listing contract files
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
        headers: { Authorization: `Bearer ${freelancer2Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/contracts/2/files`, {
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    403
  );

  // Contract client, assigned freelancer, and admin can download exact file bytes
  for (const token of [client1Token, freelancer1Token, adminToken]) {
    const dlRes = await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(dlRes.headers.get('content-disposition'), /attachment;/);
    assert.equal(await dlRes.text(), fileContent);
  }

  // Contract files listing returns safe metadata
  const listRes = await fetch(`${baseUrl}/api/v1/contracts/2/files`, {
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  const listBody = await listRes.json();
  assert.equal(listRes.status, 200);
  assert.equal(listBody.data.files.length, 1);
  assert.equal(listBody.data.files[0].filename, storedFilename);
  assert.equal(listBody.data.files[0].download_url, '/api/v1/milestones/4/deliverable');

  // Cannot delete deliverable from already approved milestone #3
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/milestones/3/deliverable`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${freelancer1Token}` },
      })
    ).status,
    409
  );

  // Assigned freelancer deletes unapproved deliverable -> disk file removed & status reset to pending
  const delRes = await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${freelancer1Token}` },
  });
  assert.equal(delRes.status, 200);

  await assert.rejects(fs.access(path.join(tempUploadDir, storedFilename)));

  const db = getDb();
  const m4 = await db.get('SELECT status, deliverable_path FROM milestones WHERE id = 4');
  assert.equal(m4.status, 'pending');
  assert.equal(m4.deliverable_path, null);
});

test('Path traversal stored in DB is blocked on download', async () => {
  const db = getDb();
  await db.run('UPDATE milestones SET deliverable_path = ? WHERE id = 4', [
    '../../etc/passwd',
  ]);

  const res = await fetch(`${baseUrl}/api/v1/milestones/4/deliverable`, {
    headers: { Authorization: `Bearer ${client1Token}` },
  });
  assert.equal(res.status, 400);

  await db.run('UPDATE milestones SET deliverable_path = NULL WHERE id = 4');
});

test('Gig attachment upload, download, ownership checks, and delete work cleanly', async () => {
  // Non-owner client2 cannot attach to client1's gig #2
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/2/attachment`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${client2Token}` },
        body: buildFileForm('brief.txt', 'unauthorized', 'text/plain'),
      })
    ).status,
    403
  );

  const briefText = 'Detailed project specification for gig 2.';
  const upRes = await fetch(`${baseUrl}/api/v1/gigs/2/attachment`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${client1Token}` },
    body: buildFileForm('brief.txt', briefText, 'text/plain'),
  });
  assert.equal(upRes.status, 200);

  const dlRes = await fetch(`${baseUrl}/api/v1/gigs/2/attachment`, {
    headers: { Authorization: `Bearer ${freelancer2Token}` },
  });
  assert.equal(dlRes.status, 200);
  assert.equal(await dlRes.text(), briefText);

  // Non-owner cannot delete attachment
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/2/attachment`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client2Token}` },
      })
    ).status,
    403
  );

  // Owner deletes attachment
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/2/attachment`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/gigs/2/attachment`, {
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    404
  );
});

test('Monthly earnings, yearly summary, CSV streaming, projects, and admin reports calculate accurately', async () => {
  // Seeded approved milestones:
  //   2026-11: #1 (350) + #2 (400) = 750 for freelancer #4 (Priya)
  //   2026-12: #3 (600) = 600 for freelancer #4 (Priya)

  // Client blocked from earnings report (403)
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reports/earnings/monthly?year=2026&month=11`, {
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );

  // Invalid month/year/format rejected (400)
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reports/earnings/monthly?year=2026&month=13`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reports/earnings/monthly?year=2026&month=11&format=xml`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    ).status,
    400
  );

  // Freelancer1 sees $750 for 2026-11
  const f1NovRes = await fetch(
    `${baseUrl}/api/v1/reports/earnings/monthly?year=2026&month=11`,
    { headers: { Authorization: `Bearer ${freelancer1Token}` } }
  );
  const f1NovBody = await f1NovRes.json();
  assert.equal(f1NovRes.status, 200);
  assert.equal(f1NovBody.data.period, '2026-11');
  assert.equal(f1NovBody.data.summary.total_earnings, 750);
  assert.equal(f1NovBody.data.summary.approved_milestones, 2);
  assert.equal(f1NovBody.data.summary.contracts_count, 1);

  // Freelancer2 sees $0 for 2026-11 (never leaks Priya's earnings)
  const f2NovBody = await (
    await fetch(`${baseUrl}/api/v1/reports/earnings/monthly?year=2026&month=11`, {
      headers: { Authorization: `Bearer ${freelancer2Token}` },
    })
  ).json();
  assert.equal(f2NovBody.data.summary.total_earnings, 0);
  assert.equal(f2NovBody.data.rows.length, 0);

  // CSV stream export for 2026-11
  const csvRes = await fetch(
    `${baseUrl}/api/v1/reports/earnings/monthly?year=2026&month=11&format=csv`,
    { headers: { Authorization: `Bearer ${freelancer1Token}` } }
  );
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get('content-type'), /text\/csv/);
  assert.match(csvRes.headers.get('content-disposition'), /monthly-earnings-2026-11\.csv/);
  const csvText = await csvRes.text();
  const lines = csvText.trim().split(/\r?\n/);
  assert.equal(lines.length, 3); // header + 2 milestones
  assert.match(lines[0], /^Period,Milestone ID,Milestone Title/);
  assert.match(lines[1], /Database & Auth Setup/);
  assert.match(lines[2], /Attendance & CSV Export/);

  // Yearly summary for 2026 (Priya: 750 in Nov + 600 in Dec = 1350)
  const yearlyRes = await fetch(`${baseUrl}/api/v1/reports/earnings/summary?year=2026`, {
    headers: { Authorization: `Bearer ${freelancer1Token}` },
  });
  const yearlyBody = await yearlyRes.json();
  assert.equal(yearlyRes.status, 200);
  assert.equal(yearlyBody.data.summary.total_earnings, 1350);
  assert.equal(yearlyBody.data.summary.approved_milestones, 3);
  assert.equal(yearlyBody.data.monthly.length, 2);

  // Monthly projects/contracts report (client1 sees contract #1 in 2026-11; client2 sees 0)
  const projC1 = await (
    await fetch(`${baseUrl}/api/v1/reports/projects/monthly?year=2026&month=11`, {
      headers: { Authorization: `Bearer ${client1Token}` },
    })
  ).json();
  assert.equal(projC1.data.summary.total_contracts, 1);
  assert.equal(projC1.data.summary.completed_contracts, 1);
  assert.equal(projC1.data.summary.total_agreed_amount, 750);

  const projC2 = await (
    await fetch(`${baseUrl}/api/v1/reports/projects/monthly?year=2026&month=11`, {
      headers: { Authorization: `Bearer ${client2Token}` },
    })
  ).json();
  assert.equal(projC2.data.summary.total_contracts, 0);

  // Monthly projects CSV export
  const projCsvRes = await fetch(
    `${baseUrl}/api/v1/reports/projects/monthly?year=2026&month=11&format=csv`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(projCsvRes.status, 200);
  assert.match(projCsvRes.headers.get('content-disposition'), /monthly-projects-2026-11\.csv/);
  assert.equal((await projCsvRes.text()).trim().split(/\r?\n/).length, 2);

  // Admin overview blocked for non-admins
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reports/admin/overview?year=2026&month=12`, {
        headers: { Authorization: `Bearer ${client1Token}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/v1/reports/admin/overview?year=2026&month=12`, {
        headers: { Authorization: `Bearer ${freelancer1Token}` },
      })
    ).status,
    403
  );

  // Admin overview JSON & CSV for 2026-12 ($600 payout to Priya)
  const adminOvRes = await fetch(
    `${baseUrl}/api/v1/reports/admin/overview?year=2026&month=12`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  const adminOvBody = await adminOvRes.json();
  assert.equal(adminOvRes.status, 200);
  assert.equal(adminOvBody.data.payouts.total_payout, 600);
  assert.equal(adminOvBody.data.payouts.approved_milestones, 1);
  assert.equal(adminOvBody.data.top_freelancers[0].freelancer_name, 'Priya Freelancer');
  assert.equal(adminOvBody.data.top_freelancers[0].total_earned, 600);

  const adminCsvRes = await fetch(
    `${baseUrl}/api/v1/reports/admin/overview?year=2026&month=12&format=csv`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(adminCsvRes.status, 200);
  assert.match(
    adminCsvRes.headers.get('content-disposition'),
    /admin-top-freelancers-2026-12\.csv/
  );
  assert.match(await adminCsvRes.text(), /Priya Freelancer/);
});
