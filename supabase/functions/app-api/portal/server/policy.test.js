import test from 'node:test';
import assert from 'node:assert/strict';
import { recordInScope } from './policy.js';

const record = {
  site: 'Octopus',
  lob: 'Live Chat',
  trainerEmail: 'trainer@example.com',
  assessorEmail: 'lead@example.com',
  submittedBy: 'lead@example.com',
};

test('site-scoped roles cannot read records for another site', () => {
  const lead = { role: 'training_lead', email: 'lead@example.com', site: 'Teleperformance' };
  assert.equal(recordInScope(record, lead), false);
  assert.equal(recordInScope(record, { ...lead, site: 'Octopus' }), true);
});

test('trainer and senior-trainer records use the original own-record scope', () => {
  const trainer = { role: 'trainer', email: 'trainer@example.com' };
  const seniorTrainer = { role: 'sr_trainer', email: 'lead@example.com' };
  assert.equal(recordInScope(record, trainer), true);
  assert.equal(recordInScope(record, { ...trainer, email: 'other@example.com' }), false);
  assert.equal(recordInScope(record, seniorTrainer), true);
  assert.equal(recordInScope(record, { ...seniorTrainer, email: 'other@example.com' }), false);
});

test('supervisors require in-house scope or explicit team/own permissions', () => {
  assert.equal(recordInScope(record, { role: 'supervisor', scope: 'in-house' }), true);
  assert.equal(recordInScope(record, { role: 'supervisor', scope: 'outsource' }), false);
  assert.equal(recordInScope(record, {
    role: 'supervisor',
    scope: 'outsource',
    email: 'lead@example.com',
    permissions: { canViewOwnDataOnly: true },
  }), true);
});

test('allowed site and LOB lists further restrict records', () => {
  const admin = { role: 'admin', allowedSites: ['Octopus'], allowedLOBs: ['Ticketing'] };
  assert.equal(recordInScope(record, admin), false);
  assert.equal(recordInScope(record, { ...admin, allowedLOBs: ['Live Chat'] }), true);
});
