import assert from 'node:assert/strict';
import test from 'node:test';
import { API_BASE, authHeaders, apiUrl } from './apiClient.js';

test('cookie mode sends no auth headers; bearer mode sends the token and mode marker', () => {
  assert.deepEqual(authHeaders('abc', false), {});
  assert.deepEqual(authHeaders('abc', true), { 'X-Auth-Mode': 'bearer', Authorization: 'Bearer abc' });
  assert.deepEqual(authHeaders('', true), { 'X-Auth-Mode': 'bearer' });
  assert.equal(apiUrl('/me'), `${API_BASE}/api/me`);
});
