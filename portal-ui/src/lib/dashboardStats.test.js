import test from 'node:test';
import assert from 'node:assert/strict';
import { average, demoOutcome, demoStats, filterRows, gradeFor, groupStats, profileStats, sortRows } from './dashboardStats.js';

const rows = [
  { id: 1, timestamp: '2026-12-14T10:00:00', trainerName: 'Ann', trainerEmail: 'ann@x.com', site: 'Octopus', lob: 'CC', assessmentType: 'Demo', scorePct: 78.2, assessorEmail: 'me@x.com' },
  { id: 2, timestamp: '2026-12-10T10:00:00', trainerName: 'Bob', trainerEmail: 'bob@x.com', site: 'Mind Bridge', lob: 'CC', assessmentType: 'Demo', scorePct: 53.6, assessorEmail: 'me@x.com' },
  { id: 3, timestamp: '2026-11-02T10:00:00', trainerName: 'Ann', trainerEmail: 'ann@x.com', site: 'Octopus', lob: 'RS', assessmentType: 'Coaching', scorePct: 100, assessorEmail: 'other@x.com' },
  { id: 4, timestamp: '2026-12-12T10:00:00', trainerName: 'Cy', trainerEmail: 'cy@x.com', site: 'Octopus', lob: 'CC', assessmentType: 'Re-demo', scorePct: 57.3, assessorEmail: 'me@x.com' },
];

test('grade bands match the Apps Script scale', () => {
  assert.equal(gradeFor(93.6).label, 'Excellent');
  assert.equal(gradeFor(76).label, 'Meets Expectations');
  assert.equal(gradeFor(57.3).label, 'Developing');
  assert.equal(gradeFor(0), null);
});

test('demo outcome follows score bands unless a result is stored', () => {
  assert.equal(demoOutcome(rows[0]), 'Accepted');
  assert.equal(demoOutcome(rows[1]), 'Rejected');
  assert.equal(demoOutcome(rows[3]), 'Re-demo');
  assert.equal(demoOutcome({ scorePct: 90, demoResult: 'Rejected' }), 'Rejected');
});

test('filters combine and the date range is inclusive', () => {
  assert.equal(filterRows(rows, { site: 'Octopus' }).length, 3);
  assert.equal(filterRows(rows, { site: 'Octopus', from: '2026-12-01', to: '2026-12-14' }).length, 2);
  assert.equal(filterRows(rows, { search: 'bob' }).length, 1);
  assert.equal(filterRows(rows, { type: 'Coaching', lob: 'RS' }).length, 1);
});

test('grouping, demos and profile numbers', () => {
  assert.equal(average(rows), 72.3);
  const bySite = groupStats(rows, (row) => row.site, { sort: 'count' });
  assert.deepEqual(bySite.map((item) => [item.key, item.count]), [['Octopus', 3], ['Mind Bridge', 1]]);
  const demos = demoStats(rows);
  assert.equal(demos.find((item) => item.key === 'Ann').accepted, 1);
  assert.equal(demos.reduce((sum, item) => sum + item.demos, 0), 3);
  assert.deepEqual(profileStats(rows, 'ME@x.com', new Date(2026, 11, 15)), { mine: 3, myAvg: 63, thisMonth: 3 });
});

test('sorting by score and date', () => {
  assert.deepEqual(sortRows(rows, 'score', 'desc').map((row) => row.id), [3, 1, 4, 2]);
  assert.deepEqual(sortRows(rows, 'date', 'asc').map((row) => row.id), [3, 2, 4, 1]);
});
