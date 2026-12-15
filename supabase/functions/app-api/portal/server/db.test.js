import test from 'node:test';
import assert from 'node:assert/strict';
import { getUserRow } from './db.js';

test('server-side database access requires the service key, not the anon key', async () => {
  const previous = {
    url: process.env.SUPABASE_URL,
    serviceKey: process.env.SUPABASE_SERVICE_KEY,
    anonKey: process.env.SUPABASE_ANON_KEY,
  };
  process.env.SUPABASE_URL = 'https://portal-test.supabase.co';
  delete process.env.SUPABASE_SERVICE_KEY;
  process.env.SUPABASE_ANON_KEY = 'test-anon-key';

  try {
    await assert.rejects(
      getUserRow('portal.user@example.com'),
      /SUPABASE_URL and SUPABASE_SERVICE_KEY are required/,
    );
  } finally {
    if (previous.url === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previous.url;
    if (previous.serviceKey === undefined) delete process.env.SUPABASE_SERVICE_KEY;
    else process.env.SUPABASE_SERVICE_KEY = previous.serviceKey;
    if (previous.anonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = previous.anonKey;
  }
});

test('user lookup normalizes email before using an exact indexed match', async () => {
  const previous = {
    url: process.env.SUPABASE_URL,
    serviceKey: process.env.SUPABASE_SERVICE_KEY,
  };
  const originalFetch = globalThis.fetch;
  process.env.SUPABASE_URL = 'https://portal-test.supabase.co';
  process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    assert.equal(url.searchParams.get('email'), 'eq.portal.user@example.com');
    return new Response(JSON.stringify([
      { id: 'other', email: 'portal.userXexample.com' },
      { id: 'match', email: 'PORTAL.USER@EXAMPLE.COM' },
    ]), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  try {
    const row = await getUserRow('  Portal.User@Example.com ');
    assert.equal(row.id, 'match');
  } finally {
    globalThis.fetch = originalFetch;
    if (previous.url === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previous.url;
    if (previous.serviceKey === undefined) delete process.env.SUPABASE_SERVICE_KEY;
    else process.env.SUPABASE_SERVICE_KEY = previous.serviceKey;
  }
});
