import assert from 'node:assert/strict';
import test from 'node:test';
import { buildIcs, canDo, computeDemoStats, hubStatusesFor, resolveInviteRecipients, rowInScope, validateSchedule } from './hub-actions.js';

const settings = { permissions: { editStatus: ['admin', 'supervisor'], approveMaterials: ['admin'], scheduleDemos: ['admin', 'supervisor', 'training_lead'] } };

test('statuses default per collection and honour form overrides', () => {
  assert.deepEqual(hubStatusesFor('demoRequests'), ['Pending', 'Scheduled', 'Completed', 'Rejected']);
  assert.ok(hubStatusesFor('materials').includes('Needs changes'));
  assert.deepEqual(hubStatusesFor('custom_x'), ['Submitted', 'Reviewed', 'Closed']);
  assert.deepEqual(hubStatusesFor('custom_x', { statuses: ['A', 'B'] }), ['A', 'B']);
});

test('permission matrix: admin always, roles from settings, canSendEmail=false blocks email actions', () => {
  assert.equal(canDo(settings, { role: 'admin' }, 'approveMaterials'), true);
  assert.equal(canDo(settings, { role: 'supervisor' }, 'approveMaterials'), false);
  assert.equal(canDo(settings, { role: 'training_lead' }, 'scheduleDemos'), true);
  assert.equal(canDo(settings, { role: 'trainer' }, 'editStatus'), false);
  assert.equal(canDo(settings, { role: 'supervisor' }, 'resendEmail'), true);
  assert.equal(canDo(settings, { role: 'supervisor', permissions: { canSendEmail: false } }, 'resendEmail'), false);
  assert.equal(canDo(settings, { role: 'admin', permissions: { canSendEmail: false } }, 'sendReminders'), false);
  assert.equal(canDo(null, { role: 'supervisor' }, 'sendReminders'), true);
  assert.equal(canDo(settings, null, 'editStatus'), false);
});

test('row scope: site, LOB and ownership', () => {
  assert.equal(rowInScope({ role: 'admin' }, { site: 'X' }), true);
  assert.equal(rowInScope({ role: 'supervisor', allowedSites: ['A'] }, { site: 'B' }), false);
  assert.equal(rowInScope({ role: 'supervisor', allowedSites: ['a'] }, { site: 'A' }), true);
  assert.equal(rowInScope({ role: 'training_lead', site: 'A' }, { site: 'B' }), false);
  assert.equal(rowInScope({ role: 'sr_trainer', email: 'me@x.com' }, { site: 'A', createdBy: 'other@x.com' }), false);
  assert.equal(rowInScope({ role: 'sr_trainer', email: 'me@x.com' }, { site: 'A', createdBy: 'ME@x.com' }), true);
});

test('schedule validation', () => {
  assert.equal(validateSchedule({ date: '2026-03-01', time: '09:00', endTime: '10:30' }), '');
  assert.match(validateSchedule({ date: '', time: '09:00', endTime: '10:00' }), /date/i);
  assert.match(validateSchedule({ date: '2026-03-01', time: '9:00', endTime: '10:00' }), /start/i);
  assert.match(validateSchedule({ date: '2026-03-01', time: '09:00', endTime: '25:00' }), /end/i);
  assert.match(validateSchedule({ date: '2026-03-01', time: '10:00', endTime: '10:00' }), /later/i);
});

test('ICS has required fields, escapes text and lists attendees', () => {
  const ics = buildIcs({ uid: 'demo-1@x', title: 'Trainer Demo: A, B', description: 'Line1\nLine2;x', date: '2026-03-01', time: '09:00', endTime: '10:30', organizer: 'org@x.com', attendees: ['c@x.com'], now: Date.UTC(2026, 0, 1) });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /METHOD:REQUEST/);
  assert.match(ics, /DTSTART;TZID=Africa\/Cairo:20260301T090000/);
  assert.match(ics, /DTEND;TZID=Africa\/Cairo:20260301T103000/);
  assert.match(ics, /SUMMARY:Trainer Demo: A\\, B/);
  assert.match(ics, /DESCRIPTION:Line1\\nLine2\;x/);
  assert.match(ics, /ATTENDEE[^\r\n]*mailto:c@x\.com/);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  for (const line of ics.split('\r\n')) assert.ok(line.length <= 75, line);
});

test('invite recipients: candidate To, requester + actor Cc, dedupe, validation', () => {
  const r = resolveInviteRecipients({ candidateEmail: 'C@x.com', requesterEmail: 'r@x.com', actorEmail: 'a@x.com' });
  assert.deepEqual(r.to, ['c@x.com']);
  assert.deepEqual(r.cc.sort(), ['a@x.com', 'r@x.com']);
  const extra = resolveInviteRecipients({ candidateEmail: 'c@x.com', requesterEmail: 'r@x.com', actorEmail: 'a@x.com', to: 'z@x.com, c@x.com', cc: 'z@x.com' });
  assert.deepEqual(extra.to.sort(), ['c@x.com', 'z@x.com']);
  assert.deepEqual(extra.cc, ['r@x.com']);
  assert.throws(() => resolveInviteRecipients({ candidateEmail: 'c@x.com', requesterEmail: 'r@x.com', to: 'bad' }), /Invalid To/);
  assert.throws(() => resolveInviteRecipients({ candidateEmail: '', requesterEmail: 'r@x.com' }), /candidate/);
  assert.throws(() => resolveInviteRecipients({ candidateEmail: 'c@x.com', requesterEmail: '' }), /requester/);
});

test('demo stats: latest outcome per candidate, unevaluated requests are pending', () => {
  const submissions = [
    { assessmentType: 'Demo', trainerEmail: 'a@x.com', scorePct: 40, timestamp: '2026-01-01' },
    { assessmentType: 'Re-demo', trainerEmail: 'a@x.com', scorePct: 80, timestamp: '2026-02-01' },
    { assessmentType: 'Demo', trainerEmail: 'b@x.com', scorePct: 60, timestamp: '2026-01-05' },
    { assessmentType: 'Demo', trainerEmail: 'c@x.com', scorePct: 10, timestamp: '2026-01-05' },
    { assessmentType: 'Coaching', trainerEmail: 'd@x.com', scorePct: 99, timestamp: '2026-01-05' },
  ];
  const demoRequests = [{ candidateEmail: 'a@x.com' }, { candidateEmail: 'E@x.com' }, { candidateEmail: 'e@x.com' }];
  assert.deepEqual(computeDemoStats({ demoRequests, submissions }), { total: 4, accepted: 1, rejected: 1, redemo: 1, pending: 1 });
});
