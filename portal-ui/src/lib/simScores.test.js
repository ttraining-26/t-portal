import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDailyScores } from './simScores.js';

const row = (over) => ({ session_date: '2026-12-15', trainee_id: 't1', full_name: 'Sara', room_code: 'RM-ABC123', team_name: 'Team A',
  department: 'Customer Care', accuracy: 90, score: 80, verification_status: 'verified', ...over });

test('averages counted sessions per trainee and day', () => {
  const [group] = computeDailyScores([row({}), row({ accuracy: 80, score: 60 })]);
  assert.equal(group.chats, 2);
  assert.equal(group.avgAccuracy, 85);
  assert.equal(group.dailyScore, 70);
});

test('anomalous and abandoned sessions are listed but not scored', () => {
  const [group] = computeDailyScores([row({}), row({ verification_status: 'anomalous', anomalous_reason: 'pasted text', score: 100 }),
    row({ verification_status: 'abandoned' })]);
  assert.equal(group.chats, 1);
  assert.equal(group.anomalous, 1);
  assert.equal(group.abandoned, 1);
  assert.equal(group.dailyScore, 80);
  assert.equal(group.reason, 'pasted text');
});

test('days without a counted session show no score, and newest day sorts first', () => {
  const groups = computeDailyScores([row({ session_date: '2026-12-14', verification_status: 'anomalous' }), row({})]);
  assert.equal(groups[0].date, '2026-12-15');
  assert.equal(groups[1].dailyScore, null);
});

test('separate trainees on the same day stay separate', () => {
  assert.equal(computeDailyScores([row({}), row({ trainee_id: 't2', full_name: 'Omar' })]).length, 2);
});
