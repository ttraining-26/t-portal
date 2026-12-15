import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addMonths, dayOf, formatRange, inRange, monthGrid, parseIso, presetRange } from './dates.js';

test('parseIso rejects impossible dates', () => {
  assert.deepEqual(parseIso('2026-02-28'), { year: 2026, month: 2, day: 28 });
  assert.equal(parseIso('2026-02-30'), null);
  assert.equal(parseIso('26-1-1'), null);
});

test('addDays and addMonths cross month and year boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.deepEqual(addMonths({ year: 2026, month: 1 }, -1), { year: 2025, month: 12 });
  assert.deepEqual(addMonths({ year: 2026, month: 11 }, 3), { year: 2027, month: 2 });
});

test('monthGrid has six Sunday-first weeks that include the month', () => {
  const grid = monthGrid(2026, 12);
  assert.equal(grid.length, 42);
  assert.equal(grid[0].iso, '2026-11-29');
  assert.equal(grid.filter((cell) => cell.inMonth).length, 31);
});

test('presets are inclusive calendar ranges', () => {
  assert.deepEqual(presetRange('last7', '2026-12-15'), { from: '2026-12-09', to: '2026-12-15' });
  assert.deepEqual(presetRange('lastMonth', '2026-01-10'), { from: '2025-12-01', to: '2025-12-31' });
  assert.deepEqual(presetRange('thisMonth', '2026-12-15'), { from: '2026-12-01', to: '2026-12-15' });
});

test('range helpers', () => {
  assert.equal(inRange('2026-12-10', '2026-12-01', '2026-12-15'), true);
  assert.equal(inRange('2026-12-16', '2026-12-01', '2026-12-15'), false);
  assert.equal(inRange('2026-12-16', '', ''), true);
  assert.equal(formatRange({ from: '2026-12-01', to: '2026-12-15' }), 'Dec 1, 2026 – Dec 15, 2026');
  assert.equal(dayOf('2026-12-14'), '2026-12-14');
  assert.equal(dayOf('nope'), '');
});
