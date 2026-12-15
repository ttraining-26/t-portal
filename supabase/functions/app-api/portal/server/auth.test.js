import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { getSessionUser, login, changePassword, confirmPasswordReset, issueInitialPassword, logout } from './auth.js';

const email = 'portal.user@example.com';
const row = {
  id: encodeURIComponent(email),
  email,
  status: 'Active',
  data: {
    name: 'Portal User',
    role: 'training_lead',
    site: 'Octopus',
    assessorTitle: 'Site Training Manager',
  },
};

function installSupabaseMock() {
  process.env.SUPABASE_URL = 'https://portal-test.supabase.co';
  process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
  process.env.AUTH_PEPPER = 'test-auth-pepper-that-is-long-enough-123';
  process.env.SESSION_HMAC_SECRET = 'test-session-secret-that-is-long-enough-123';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (url.pathname.endsWith('/rest/v1/users') && options.method === 'PATCH') {
      const filters = url.searchParams;
      if (filters.get('id') === `eq.${row.id}`) {
        for (const [key, filter] of filters) {
          if (!key.startsWith('data->')) continue;
          const parts = key.slice(6).split(/->>?/);
          const actual = parts.reduce((value, part) => value?.[part], row.data);
          if (String(actual) !== filter.slice(3)) {
            return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
          }
        }
        row.data = JSON.parse(options.body).data;
        return new Response(JSON.stringify([{ ...row }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
    }
    if (url.pathname.endsWith('/rest/v1/users')) {
      return new Response(JSON.stringify([row]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.pathname.endsWith('/rest/v1/hub_submissions')) {
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected mocked Supabase request: ${options.method || 'GET'} ${url.pathname}`);
  };
  return () => { globalThis.fetch = originalFetch; };
}

function legacyPasswordHash(password, salt, pepper, iterations = 2000) {
  const message = `${salt}:${pepper}`;
  let digest = createHmac('sha256', password).update(message).digest();
  for (let round = 1; round < iterations; round += 1) {
    digest = createHmac('sha256', digest.toString('base64')).update(message).digest();
  }
  return { salt, hash: digest.toString('base64'), iterations, algo: `hmac-sha256-x${iterations}` };
}

test('active users get a one-time initial password, must change it, and can revoke their session', async () => {
  const restore = installSupabaseMock();
  row.data = {
    name: 'Portal User',
    role: 'training_lead',
    site: 'Octopus',
    assessorTitle: 'Site Training Manager',
  };
  try {
    const issued = await issueInitialPassword(email, 'admin@example.com');
    assert.equal(issued.email, email);
    assert.notEqual(issued.password, 'Welcome!2026');
    const result = await login('  PORTAL.USER@EXAMPLE.COM ', issued.password);
    assert.equal(result.ok, true);
    assert.equal(result.mustChangePassword, true);
    assert.equal((await login(email, issued.password)).ok, false);
    const firstSession = await getSessionUser(result.token);
    assert.equal(firstSession.email, email);
    assert.equal(firstSession.role, 'training_lead');
    assert.equal(firstSession.mustChangePassword, true);
    assert.equal(Object.hasOwn(firstSession, '_auth'), false);

    const nextToken = await changePassword(firstSession, '', 'Portal!Secure2026');
    const changedSession = await getSessionUser(nextToken);
    assert.equal(changedSession.mustChangePassword, false);
    assert.equal(await getSessionUser(result.token), null);
    assert.equal((await login(email, 'Portal!Secure2026')).ok, true);

    await logout(changedSession);
    assert.equal(await getSessionUser(nextToken), null);
  } finally {
    restore();
  }
});

test('a concurrent second login cannot reuse a one-time initial password', async () => {
  const restore = installSupabaseMock();
  row.status = 'Active';
  row.data = { name: 'Portal User', role: 'trainer', site: 'Octopus' };
  try {
    const issued = await issueInitialPassword(email, 'admin@example.com');
    const results = await Promise.all([login(email, issued.password), login(email, issued.password)]);
    assert.equal(results.filter((result) => result.ok).length, 1);
    assert.equal(results.filter((result) => !result.ok).length, 1);
  } finally {
    restore();
  }
});

test('a password-reset link is consumed atomically and cannot be replayed', async () => {
  const restore = installSupabaseMock();
  row.status = 'Active';
  const issuedAt = Date.now();
  row.data = {
    name: 'Portal User',
    role: 'trainer',
    site: 'Octopus',
    _auth: { lastResetTokenIat: issuedAt },
  };
  const payload = Buffer.from(JSON.stringify({
    purpose: 'reset',
    email,
    iat: issuedAt,
    exp: issuedAt + 30 * 60 * 1000,
  })).toString('base64url');
  const signature = createHmac('sha256', process.env.SESSION_HMAC_SECRET).update(payload).digest('base64url');
  const token = `${payload}.${signature}`;
  try {
    await confirmPasswordReset(token, 'Portal!Secure2026');
    await assert.rejects(confirmPasswordReset(token, 'Portal!Secure2027'), /invalid or has expired/);
  } finally {
    restore();
  }
});

test('existing Apps Script HMAC-sha256-x2000 password hashes remain verifiable', async () => {
  const restore = installSupabaseMock();
  row.status = 'Active';
  row.data = {
    name: 'Portal User',
    role: 'training_lead',
    site: 'Octopus',
    _auth: {
      passwordHash: legacyPasswordHash(
        'Existing!Password2026',
        'legacy-salt',
        process.env.AUTH_PEPPER,
      ),
      failedAttempts: 0,
      lockedUntil: null,
      mustChangePassword: false,
      initialPasswordUsed: true,
    },
  };
  try {
    const result = await login(email, 'Existing!Password2026');
    assert.equal(result.ok, true);
    assert.equal(result.mustChangePassword, false);
  } finally {
    restore();
  }
});

test('inactive users cannot authenticate', async () => {
  const restore = installSupabaseMock();
  row.status = 'Inactive';
  try {
    const result = await login(email, 'anything');
    assert.equal(result.ok, false);
  } finally {
    row.status = 'Active';
    restore();
  }
});
