import test from 'node:test';
import assert from 'node:assert/strict';
import { decideViewAs, previewUser } from './view-as.js';

const admin = { email: 'a@x.com', name: 'Admin', role: 'admin' };

test('no header or own email means no preview', () => {
  assert.equal(decideViewAs({ user: admin, header: '', method: 'GET' }).action, 'none');
  assert.equal(decideViewAs({ user: admin, header: ' A@x.com ', method: 'POST' }).action, 'none');
});
test('only admins may preview', () => {
  const result = decideViewAs({ user: { email: 'l@x.com', role: 'training_lead' }, header: 'a@x.com', method: 'GET' });
  assert.deepEqual([result.action, result.status, result.code], ['deny', 403, 'VIEW_AS_FORBIDDEN']);
});
test('reads are previewed, every write is refused', () => {
  assert.deepEqual(decideViewAs({ user: admin, header: 'T@x.com', method: 'get' }), { action: 'lookup', email: 't@x.com' });
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const result = decideViewAs({ user: admin, header: 't@x.com', method });
    assert.deepEqual([result.action, result.code], ['deny', 'VIEW_AS_READ_ONLY']);
  }
});
test('preview user keeps the target identity and records who is really signed in', () => {
  const preview = previewUser(admin, { email: 't@x.com', name: 'T', role: 'trainer', permissions: {} });
  assert.equal(preview.role, 'trainer');
  assert.deepEqual(preview.viewAs.admin, { email: 'a@x.com', name: 'Admin' });
});
