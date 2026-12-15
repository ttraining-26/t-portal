import test from 'node:test';
import assert from 'node:assert/strict';

process.env.EDGE_FUNCTION = '1';
process.env.NODE_ENV = 'production';
process.env.APP_ORIGIN = 'https://portal.example.test';

const { handlePortalRequest } = await import('./index.js');

test('Fetch handler dispatches existing Express health route', async () => {
  const response = await handlePortalRequest(
    new Request('https://project.example/functions/v1/app-api/portal/api/health'),
    '/api/health',
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, emailConfigured: false });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('Fetch handler rejects unapproved origins, including preflight', async () => {
  const response = await handlePortalRequest(
    new Request('https://project.example/functions/v1/app-api/portal/api/health', {
      method: 'OPTIONS',
      headers: { origin: 'https://unapproved.example.test' },
    }),
    '/api/health',
  );
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'Request origin is not allowed.' });
});

test('Fetch handler parses JSON bodies before dispatch', async () => {
  const response = await handlePortalRequest(
    new Request('https://project.example/functions/v1/app-api/portal/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    }),
    '/api/auth/login',
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Invalid JSON request body.' });
});

test('Fetch handler runs route middleware with the Fetch request identity', async () => {
  const response = await handlePortalRequest(
    new Request('https://project.example/functions/v1/app-api/portal/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: '', password: '' }),
    }),
    '/api/auth/login',
  );
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Invalid email or password.' });
});
