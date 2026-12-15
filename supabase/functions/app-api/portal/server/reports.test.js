import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalibration, buildProgress, canViewCalibration, extractRatings } from './reports.js';

const sections = { floorSupport: [{ id: 'q1', label: 'Greeting', type: 'rating' }, { id: 'q2', label: 'Probing', type: 'rating' }, { id: 'n', label: 'Notes', type: 'text' }] };
const ev = (assessor, q1, q2, pct, extra = {}) => ({ trainerEmail: 't@x.com', assessorEmail: assessor, assessmentType: 'Trainer Evaluation', timestamp: '2026-03-10T10:00:00Z', site: 'Octopus', scorePct: pct, q1, q2, ...extra });

test('ratings come from rating questions only', () => {
  assert.deepEqual(extractRatings({ q1: '4', q2: 6, n: 'x' }, sections), [{ label: 'Greeting', score: 4 }]);
});

test('calibration pairs In-House vs BPOs and flags mismatches', () => {
  const scopeByEmail = { 'a@x.com': 'in-house', 'b@x.com': 'bpos', 'c@x.com': 'BPOs' };
  const report = buildCalibration({ sections, scopeByEmail, submissions: [ev('a@x.com', 4, 4, 80), ev('b@x.com', 4, 4, 82), ev('c@x.com', 2, 5, 40)] });
  assert.equal(report.summary.total, 2);
  const agree = report.rows.find((r) => r.bAssessor === 'b@x.com');
  assert.equal(agree.calibrated, true);
  assert.equal(report.rows.find((r) => r.bAssessor === 'c@x.com').calibrated, false);
  assert.equal(report.rows[0].calibrated, false); // mismatches first
  assert.equal(buildCalibration({ sections, scopeByEmail, submissions: [ev('a@x.com', 4, 4, 80), ev('b@x.com', 4, 4, 82)], filters: { mode: 'inhouse_vs_inhouse' } }).rows.length, 0);
  assert.equal(buildCalibration({ sections, scopeByEmail, submissions: [ev('a@x.com', 4, 4, 80), ev('b@x.com', 4, 4, 82)], filters: { month: '2026-02' } }).rows.length, 0);
});

test('calibration is limited to admin, supervisor and In-House users', () => {
  assert.equal(canViewCalibration({ role: 'admin' }), true);
  assert.equal(canViewCalibration({ role: 'training_lead', scope: 'in-house' }), true);
  assert.equal(canViewCalibration({ role: 'training_lead', scope: 'bpos' }), false);
});

test('progress counts only what the trainer\'s own manager filed in the month', () => {
  const trainers = [{ email: 't@x.com', name: 'T', manager: 'm@x.com', managerName: 'M', site: 'Octopus' }, { email: 'u@x.com', name: 'U', manager: 'm@x.com', managerName: 'M', site: 'Octopus' }];
  const subs = [
    { trainerEmail: 't@x.com', assessorEmail: 'm@x.com', assessmentType: 'Trainer Evaluation', timestamp: '2026-03-05T10:00:00Z' },
    { trainerEmail: 't@x.com', assessorEmail: 'm@x.com', assessmentType: 'Coaching', timestamp: '2026-03-06T10:00:00Z' },
    { trainerEmail: 'u@x.com', assessorEmail: 'other@x.com', assessmentType: 'Trainer Evaluation', timestamp: '2026-03-05T10:00:00Z' },
    { trainerEmail: 'u@x.com', assessorEmail: 'm@x.com', assessmentType: 'Coaching', timestamp: '2026-02-05T10:00:00Z' },
  ];
  const report = buildProgress({ trainers, submissions: subs, settings: { tofTarget: 1, coachingTarget: 1, deadlineDay: 25, supervisorTargets: {} }, filters: { month: '2026-03' }, now: new Date(2026, 2, 20) });
  assert.equal(report.totalDone, 1);
  assert.equal(report.overallPct, 50);
  assert.equal(report.deadline.daysLeft, 5);
  assert.equal(report.trainers.find((t) => t.trainerEmail === 'u@x.com').fulfilled, false);
  const weekly = buildProgress({ trainers, submissions: subs, settings: { tofTarget: 1, coachingTarget: 1, deadlineDay: 25, supervisorTargets: { 'm@x.com': { cadence: 'weekly' } } }, filters: { month: '2026-03' }, now: new Date(2026, 2, 20) });
  assert.equal(weekly.trainers[0].tofTarget, 5);
  const own = buildProgress({ trainers, submissions: subs, settings: { tofTarget: 1, coachingTarget: 1, supervisorTargets: {} }, lockToOwn: true, viewerEmail: 'nobody@x.com', now: new Date(2026, 2, 20) });
  assert.equal(own.totalTrainers, 0);
});
