import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHubConfirmation, hubEmailRows, sendHubConfirmation } from './hub-email.js';
import { normalizeStructure } from './structure.js';

const demo = { site: 'Octopus', candidateEmail: 'c@x.com', currentLob: 'Live Chat', demoLob: 'Ticketing', requestedDate: '2026-01-15', tenure: '6', submittedBy: 'lead@x.com' };
const form = (id) => normalizeStructure({}).forms.find((item) => item.id === id);
const user = { email: 'lead@x.com', name: 'Lead <b>' };

test('defaults render placeholders from submitted data', () => {
  const built = buildHubConfirmation('demoRequest', demo, {}, user);
  assert.equal(built.subject, 'Demo Request Received - Octopus');
  assert.match(built.html, /c@x\.com/);
  assert.match(built.html, /6 Months/);
  assert.doesNotMatch(built.html, /Lead <b>/); // recipient name is escaped
  assert.equal(buildHubConfirmation('custom', demo, {}, user), null);
});

test('saved template overrides subject, cc and disabled flag', () => {
  const stored = { material: { subject: 'Got {{title}}', cc: 'Boss@x.com', enabled: false } };
  const built = buildHubConfirmation('material', { title: 'Deck', site: 'A', file: 'https://drive.google.com/x' }, stored, user);
  assert.equal(built.subject, 'Got Deck');
  assert.deepEqual(built.cc, ['boss@x.com']);
  assert.equal(built.enabled, false);
  assert.match(hubEmailRows('material', { file: 'https://drive.google.com/x' }), /View uploaded file/);
  assert.doesNotMatch(hubEmailRows('material', { file: 'javascript:alert(1)' }), /href/);
});

test('sends to the submitter with template cc/bcc, de-duplicated', async () => {
  const sent = [];
  const deps = { loadTemplates: async () => ({ demoRequest: { cc: 'lead@x.com, team@x.com', bcc: 'team@x.com' } }), sendMail: async (message) => { sent.push(message); } };
  const result = await sendHubConfirmation({ form: form('demoRequest'), data: demo, user, deps });
  assert.deepEqual([result.status, result.sent], ['OK - Confirmation Sent', true]);
  assert.equal(sent[0].to, 'lead@x.com');
  assert.deepEqual(sent[0].cc, ['team@x.com']);
  assert.equal(sent[0].bcc, undefined);
});

test('disabled template, missing postSubmit and unknown keys do not send', async () => {
  let calls = 0;
  const base = { sendMail: async () => { calls += 1; } };
  const off = await sendHubConfirmation({ form: form('activities'), data: { meetingType: 'Coaching', submittedBy: 'a@x.com' }, user, deps: { ...base, loadTemplates: async () => ({ activities: { enabled: false } }) } });
  assert.match(off.status, /^OFF/);
  assert.equal((await sendHubConfirmation({ form: { id: 'c' }, data: {}, user, deps: base })).status, 'SKIPPED');
  assert.match((await sendHubConfirmation({ form: { postSubmit: { email: 'x' } }, data: {}, user, deps: base })).status, /^SKIPPED/);
  assert.equal(calls, 0);
});

test('mail failures never throw and never leak details', async () => {
  const loadTemplates = async () => ({});
  const data = { ...demo };
  const run = (error) => sendHubConfirmation({ form: form('demoRequest'), data, user, deps: { loadTemplates, sendMail: async () => { throw error; } } });
  assert.match((await run(Object.assign(new Error('HTTPS email is not configured.'), { code: 'EMAIL_NOT_CONFIGURED' }))).status, /^SKIPPED - Email is not configured/);
  const auth = await run(Object.assign(new Error('535 bad password hunter2'), { code: 'EAUTH' }));
  assert.match(auth.status, /credentials/);
  assert.doesNotMatch(auth.status, /hunter2/);
  assert.match((await run(new Error('boom secret-token'))).status, /could not be sent$/);
  const broken = await sendHubConfirmation({ form: form('demoRequest'), data, user, deps: { loadTemplates: async () => { throw new Error('db down'); }, sendMail: async () => {} } });
  assert.match(broken.status, /^FAIL/);
});

test('a hanging mail server times out', async () => {
  const result = await sendHubConfirmation({ form: form('demoRequest'), data: demo, user, deps: { loadTemplates: async () => ({}), sendMail: () => new Promise(() => {}), timeoutMs: 20 } });
  assert.match(result.status, /unavailable/);
});
