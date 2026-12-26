const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test';

const app = require('../src/app');
const ApiError = require('../src/utils/apiError.util');
const { requireEnv } = require('../src/config/env');

let server;
let baseUrl;

test.before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('GET / returns API welcome response', async () => {
  const res = await fetch(`${baseUrl}/`);
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.health, '/api/v1/health');
});

test('GET /api/v1/health returns server health info', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.phase, 'phase-1-sqlite');
  assert.equal(body.data.module, 1);
  assert.equal(typeof body.data.uptimeSeconds, 'number');
  assert.ok(body.data.timestamp);
});

test('Unknown route returns 404 JSON error', async () => {
  const res = await fetch(`${baseUrl}/api/v1/unknown-route`);
  const body = await res.json();

  assert.equal(res.status, 404);
  assert.equal(body.success, false);
  assert.match(body.error.message, /Route not found/);
});

test('Malformed JSON body returns 400 JSON error', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  const body = await res.json();

  assert.equal(res.status, 400);
  assert.equal(body.success, false);
  assert.equal(body.error.message, 'Invalid JSON payload');
});

test('ApiError sets statusCode, message, and details', () => {
  const err = new ApiError(422, 'Validation failed', [{ field: 'email' }]);

  assert.equal(err.statusCode, 422);
  assert.equal(err.message, 'Validation failed');
  assert.deepEqual(err.details, [{ field: 'email' }]);
  assert.equal(err.isOperational, true);
});

test('requireEnv throws for missing or placeholder secrets', () => {
  assert.throws(() => requireEnv('JWT_SECRET', ''), /JWT_SECRET/);
  assert.throws(
    () => requireEnv('JWT_SECRET', 'replace_with_a_long_random_secret'),
    /JWT_SECRET/
  );
  assert.equal(requireEnv('JWT_SECRET', 'valid-secret'), 'valid-secret');
});
