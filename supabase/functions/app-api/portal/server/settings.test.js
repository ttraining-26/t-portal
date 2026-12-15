import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STRUCTURE } from './default-structure.js';
import {
  buildEvalSources, buildTemplatedEmail, hierarchyWouldCycle, mergeAccessConfig, mergePortalSettings,
  resolveEmailTemplate, sanitizeAccessConfig, sanitizePortalSettings, sanitizeStructure,
} from './settings.js';

test('admin can never be locked out by the access matrix', () => {
  const config = mergeAccessConfig({ visibility: { admin: { tof: false } }, dataScopes: { admin: 'own' } });
  assert.equal(config.visibility.admin.tof, true);
  assert.equal(config.dataScopes.admin, 'global');
  assert.equal(config.visibility.trainer.tof, false);
  assert.equal(config.visibility.trainer.typing, true);
  assert.throws(() => sanitizeAccessConfig(null));
});

test('portal settings clamp the deadline and always keep admin on every action', () => {
  const settings = sanitizePortalSettings({ deadlineDay: 40, tofTarget: 2, permissions: { editStatus: ['supervisor'] }, ccEmail: 'a@x.com; bad; A@x.com' });
  assert.equal(settings.deadlineDay, 28);
  assert.deepEqual(settings.permissions.editStatus.sort(), ['admin', 'supervisor']);
  assert.equal(settings.ccEmail, 'a@x.com');
  assert.deepEqual(mergePortalSettings(null).permissions.sendFeedbackEmail.sort(), ['admin', 'supervisor']);
});

test('trainer picker merges active trainer users with roster rows, carries emails, and scopes by site', () => {
  const users = [
    { email: 'Ana@x.com', name: 'Ana', role: 'trainer', status: 'Active', site: 'Octopus', reportsToEmail: 'lead@x.com' },
    { email: 'off@x.com', name: 'Off', role: 'trainer', status: 'Inactive', site: 'Octopus' },
    { email: 'lead@x.com', name: 'Lead', role: 'training_lead', status: 'Active', site: 'Octopus' },
    { email: 'zed@x.com', name: 'Zed', role: 'trainer', status: 'Active', site: 'Transcom' },
  ];
  const roster = [{ trainerEmail: 'ana@x.com', trainerName: 'Ana R', site: 'Octopus' }, { trainerEmail: 'rost@x.com', trainerName: 'Rost', site: 'Octopus', managerEmail: 'lead@x.com' }];
  const viewer = { role: 'training_lead', site: 'Octopus', email: 'lead@x.com' };
  const { trainers } = buildEvalSources({ users, roster, demoRequests: [], submissions: [], viewer });
  assert.deepEqual(trainers.map((t) => t.email), ['ana@x.com', 'rost@x.com']);
  assert.equal(trainers[0].managerName, 'Lead');
  assert.equal(buildEvalSources({ users, roster, demoRequests: [], submissions: [], viewer: { role: 'admin' } }).trainers.length, 3);
});

test('demo pool: rejected/re-demo candidates return, evaluated candidates leave the pending list', () => {
  const submissions = [
    { assessmentType: 'Demo', trainerEmail: 'c1@x.com', scorePct: 60, timestamp: '2026-01-02', site: 'S', lob: 'L' },
    { assessmentType: 'Demo', trainerEmail: 'c2@x.com', scorePct: 90, timestamp: '2026-01-02' },
  ];
  const demoRequests = [{ candidateEmail: 'c2@x.com', status: 'Pending' }, { candidateEmail: 'c3@x.com', status: 'Pending' }, { candidateEmail: 'c4@x.com', status: 'Completed' }];
  const result = buildEvalSources({ users: [], roster: [], demoRequests, submissions, viewer: { role: 'admin' } });
  assert.deepEqual(result.redemoPool.map((c) => [c.email, c.result]), [['c1@x.com', 'Re-demo']]);
  assert.deepEqual(result.demoPending.map((c) => c.email), ['c3@x.com']);
});

test('reporting hierarchy rejects cycles', () => {
  const profiles = { a: { reportsToEmail: 'b' }, b: { reportsToEmail: 'c' }, c: { reportsToEmail: '' } };
  assert.equal(hierarchyWouldCycle(profiles, 'c', 'a'), true);
  assert.equal(hierarchyWouldCycle(profiles, 'a', 'c'), false);
});

test('schema builder keeps built-in evaluation routes and drops invalid fields', () => {
  const next = sanitizeStructure({ sites: ['A', 'A', 'B'], lobs: ['L'], sections: { briefing: [{ id: 'q 1!', label: 'Q', type: 'bogus' }, { id: '' }] }, hiddenSites: ['Z', 'A'] }, DEFAULT_STRUCTURE);
  assert.deepEqual(next.sites, ['A', 'B']);
  assert.deepEqual(next.hiddenSites, ['A']);
  assert.equal(next.sections.briefing.length, 1);
  assert.equal(next.sections.briefing[0].id, 'q1');
  assert.equal(next.sections.briefing[0].type, 'text');
  assert.ok(next.sections.floorSupport.length > 0);
  assert.ok(next.forms.some((form) => form.id === 'demoRequest'));
  assert.throws(() => sanitizeStructure({ sites: [], lobs: ['x'] }, DEFAULT_STRUCTURE), /site/);
});

test('email templates render placeholders and honor the enabled switch', () => {
  const template = { ...resolveEmailTemplate('material', {}), subject: 'Hi {{title}}' };
  const built = buildTemplatedEmail('material', { title: 'Deck' }, template, { recipientName: 'Sam' });
  assert.equal(built.subject, 'Hi Deck');
  assert.match(built.html, /Hello Sam/);
  assert.match(built.text, /Hello Sam/);
  const invite = buildTemplatedEmail('invitation', { initialPassword: 'one-time-code' }, resolveEmailTemplate('invitation', {}));
  assert.match(invite.text, /one-time-code/);
  assert.equal(buildTemplatedEmail('material', {}, { ...template, enabled: false }).enabled, false);
});

import { scopeTrainers } from './settings.js';
const pool = [
  { email: 'a@x.com', name: 'A', site: 'Octopus', manager: 'sr@x.com' },
  { email: 'b@x.com', name: 'B', site: 'Transcom', manager: '' },
  { email: 'c@x.com', name: 'C', site: '', manager: '' },
];
test('trainer picker scope: admin / All / in-house see everyone', () => {
  assert.equal(scopeTrainers(pool, { role: 'admin', site: 'Octopus' }).length, 3);
  assert.equal(scopeTrainers(pool, { role: 'supervisor', site: '', allSites: true }).length, 3);
  assert.equal(scopeTrainers(pool, { role: 'supervisor', site: 'All' }).length, 3);
  assert.equal(scopeTrainers(pool, { role: 'supervisor', scope: 'In-House', site: 'Octopus' }).length, 3);
  assert.equal(scopeTrainers(pool, { role: 'supervisor', site: '' }).length, 3);
});
test('trainer picker scope: site-scoped roles and sr_trainer stay restricted', () => {
  assert.deepEqual(scopeTrainers(pool, { role: 'training_lead', site: 'octopus' }).map((t) => t.email), ['a@x.com']);
  assert.deepEqual(scopeTrainers(pool, { role: 'training_lead', site: '' }), []);
  assert.deepEqual(scopeTrainers(pool, { role: 'supervisor', site: '', allowedSites: ['Transcom'] }).map((t) => t.email), ['b@x.com']);
  assert.deepEqual(scopeTrainers(pool, { role: 'sr_trainer', email: 'SR@x.com' }).map((t) => t.email), ['a@x.com']);
});

test('trainers stored with a capitalised role (legacy "Trainer") still reach the picker', () => {
  const sources = buildEvalSources({
    users: [{ email: 'T@x.com', name: 'T', role: 'Trainer', status: 'Active', site: 'Octopus' }, { email: 'x@x.com', role: 'training_lead', status: 'Active' }],
    roster: [], demoRequests: [], submissions: [], viewer: { role: 'admin', site: 'All' },
  });
  assert.deepEqual(sources.trainers.map((t) => t.email), ['t@x.com']);
});
