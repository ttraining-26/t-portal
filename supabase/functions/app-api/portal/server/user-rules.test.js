import test from 'node:test';
import assert from 'node:assert/strict';
import { RuleError, authorizeUserWrite, buildUserProfile, normalizeAuthType, normalizeScope, pickTitle } from './user-rules.js';

test('scope normalization matches Apps Script', () => {
  assert.equal(normalizeScope('bpo'), 'BPOs');
  assert.equal(normalizeScope(' BPOs '), 'BPOs');
  assert.equal(normalizeScope('in house'), 'In-House');
  assert.equal(normalizeScope('InHouse'), 'In-House');
  assert.equal(normalizeScope('in-house'), 'In-House');
  assert.equal(normalizeScope(''), '');
  assert.equal(normalizeScope(' Custom '), 'Custom');
});

test('title falls back assessorTitle → assessor_title → title and stays synchronized', () => {
  assert.equal(pickTitle({ assessor_title: ' A ' }), 'A');
  assert.equal(pickTitle({ title: ' B ' }), 'B');
  assert.equal(pickTitle({ assessorTitle: '', title: 'B' }), '');
  const user = buildUserProfile({ email: 'A@x.com', role: 'Training Lead', site: 'Octopus', title: '  Site Training Manager ' });
  assert.equal(user.assessorTitle, 'Site Training Manager');
  assert.equal(user.title, user.assessorTitle);
  assert.equal(user.role, 'training_lead');
  assert.equal(user.email, 'a@x.com');
});

test('omitted title, manager and status keep stored values', () => {
  const existing = { assessorTitle: 'Keep', reportsToEmail: 'm@x.com', managerName: 'M', status: 'Inactive', team: 'T' };
  const user = buildUserProfile({ email: 'a@x.com', role: 'trainer' }, existing);
  assert.equal(user.assessorTitle, 'Keep');
  assert.equal(user.reportsToEmail, 'm@x.com');
  assert.equal(user.status, 'Inactive');
  assert.equal(buildUserProfile({ email: 'a@x.com', role: 'trainer', managerEmail: '' }, existing).reportsToEmail, '');
});

test('validation: role, site-scoped site, self-manager, authType', () => {
  assert.throws(() => buildUserProfile({ email: 'a@x.com', role: 'boss' }), RuleError);
  assert.throws(() => buildUserProfile({ email: 'a@x.com', role: 'training_lead', site: 'All' }), /site/i);
  assert.throws(() => buildUserProfile({ email: 'a@x.com', role: 'trainer', managerEmail: 'a@x.com' }), /themselves/);
  assert.equal(normalizeAuthType('Password'), 'password');
  assert.equal(normalizeAuthType('google'), 'workspace');
  assert.equal(normalizeAuthType(''), 'password');
});

test('non-admin managers cannot escalate or leave their site', () => {
  const caller = { email: 'lead@x.com', role: 'training_lead', site: 'Octopus', scope: 'bpos' };
  const make = (extra) => buildUserProfile({ email: 'n@x.com', role: 'trainer', site: 'Octopus', ...extra });
  assert.doesNotThrow(() => authorizeUserWrite(caller, null, make({})));
  assert.throws(() => authorizeUserWrite(caller, null, make({ role: 'admin' })), /admin/);
  assert.throws(() => authorizeUserWrite(caller, null, make({ site: 'Transcom' })), /own site/);
  assert.throws(() => authorizeUserWrite(caller, { role: 'trainer', site: 'Transcom' }, make({})), /own site/);
  assert.throws(() => authorizeUserWrite(caller, null, make({ scope: 'in-house' })), /scope/);
  assert.doesNotThrow(() => authorizeUserWrite(caller, null, make({ scope: 'BPO' })));
  const self = { email: 'lead@x.com', role: 'training_lead', site: 'Octopus', status: 'Active' };
  assert.throws(() => authorizeUserWrite(caller, self, buildUserProfile({ ...self, role: 'supervisor' })), /own role/);
  assert.doesNotThrow(() => authorizeUserWrite({ role: 'admin', email: 'z@x.com' }, null, make({ role: 'admin' })));
});
