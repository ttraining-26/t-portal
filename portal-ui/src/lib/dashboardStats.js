// Pure aggregation for the Reports dashboard (rows = evaluations from /submissions).
import { dayOf, inRange } from './dates.js';

export const GRADES = [
  { min: 90, label: 'Excellent', tone: 'good' },
  { min: 76, label: 'Meets Expectations', tone: 'good' },
  { min: 56, label: 'Developing', tone: 'warn' },
  { min: 36, label: 'Needs Improvement', tone: 'bad' },
  { min: 0.0001, label: 'Unsatisfactory', tone: 'bad' },
];

export function gradeFor(pct) {
  const value = Number(pct);
  if (!value) return null;
  return GRADES.find((grade) => value >= grade.min) || null;
}

/** Demo outcome: the stored result when there is one, otherwise the Apps Script score bands. */
export function demoOutcome(row) {
  const stored = String(row.demoResult || row.result || '').trim();
  if (/^accept/i.test(stored)) return 'Accepted';
  if (/^re-?demo/i.test(stored)) return 'Re-demo';
  if (/^reject/i.test(stored)) return 'Rejected';
  const pct = Number(row.scorePct);
  if (!pct) return '';
  return pct >= 76 ? 'Accepted' : pct >= 56 ? 'Re-demo' : 'Rejected';
}

export const isDemo = (row) => row.assessmentType === 'Demo' || row.assessmentType === 'Re-demo';
export const rowDay = (row) => dayOf(row.timestamp) || dayOf(row.createdAt) || dayOf(row.date) || dayOf(row.submittedAt);
export const assessorOf = (row) => row.assessorName || row.assessor || row.assessorEmail || '';

const lower = (value) => String(value || '').toLowerCase();

/** filters: { search, site, type, lob, assessor, scope, from, to } ('' = no filter). */
export function filterRows(rows, filters = {}) {
  const search = lower(filters.search).trim();
  return rows.filter((row) => {
    if (filters.site && row.site !== filters.site) return false;
    if (filters.type && row.assessmentType !== filters.type) return false;
    if (filters.lob && row.lob !== filters.lob) return false;
    if (filters.assessor && assessorOf(row) !== filters.assessor) return false;
    if (filters.scope && (row.scope || '') !== filters.scope) return false;
    if ((filters.from || filters.to) && !inRange(rowDay(row), filters.from, filters.to)) return false;
    if (search && !lower(`${row.trainerName} ${row.trainerEmail} ${row.site} ${row.lob} ${row.assessmentType} ${row.batch || ''} ${assessorOf(row)}`).includes(search)) return false;
    return true;
  });
}

export function distinct(rows, pick) {
  return [...new Set(rows.map(pick).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b)));
}

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const scoresOf = (rows) => rows.map((row) => Number(row.scorePct)).filter((value) => value > 0);

export function average(rows) {
  const value = mean(scoresOf(rows));
  return value === null ? null : Math.round(value * 10) / 10;
}

/** Group rows and return [{ key, count, avg, grade }] sorted by average (high first) or by count. */
export function groupStats(rows, keyOf, { sort = 'avg', limit } = {}) {
  const map = new Map();
  rows.forEach((row) => {
    const key = keyOf(row);
    if (!key) return;
    (map.get(key) || map.set(key, []).get(key)).push(row);
  });
  const list = [...map.entries()].map(([key, group]) => {
    const avg = average(group);
    return { key, count: group.length, avg, grade: gradeFor(avg) };
  });
  list.sort(sort === 'count' ? (a, b) => b.count - a.count || (b.avg || 0) - (a.avg || 0) : (a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.count - a.count);
  return limit ? list.slice(0, limit) : list;
}

/** Demo table: one line per trainer with outcome counts. */
export function demoStats(rows) {
  const map = new Map();
  rows.filter(isDemo).forEach((row) => {
    const key = row.trainerName || row.trainerEmail;
    if (!key) return;
    const entry = map.get(key) || { key, demos: 0, accepted: 0, redemo: 0, rejected: 0, scores: [] };
    entry.demos += 1;
    const outcome = demoOutcome(row);
    if (outcome === 'Accepted') entry.accepted += 1;
    else if (outcome === 'Re-demo') entry.redemo += 1;
    else if (outcome === 'Rejected') entry.rejected += 1;
    if (Number(row.scorePct) > 0) entry.scores.push(Number(row.scorePct));
    map.set(key, entry);
  });
  return [...map.values()].map(({ scores, ...entry }) => ({ ...entry, avg: scores.length ? Math.round(mean(scores) * 10) / 10 : null }))
    .sort((a, b) => b.demos - a.demos || (b.avg || 0) - (a.avg || 0));
}

export function profileStats(rows, email, now = new Date()) {
  const mine = rows.filter((row) => lower(row.assessorEmail) === lower(email));
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return {
    mine: mine.length,
    myAvg: average(mine),
    thisMonth: mine.filter((row) => rowDay(row).startsWith(month)).length,
  };
}

export function sortRows(rows, key, dir = 'desc') {
  const factor = dir === 'asc' ? 1 : -1;
  const value = (row) => (key === 'score' ? Number(row.scorePct) || 0 : key === 'date' ? (row.timestamp || row.createdAt || '') : lower(key === 'trainer' ? row.trainerName || row.trainerEmail : key === 'site' ? row.site : row.assessmentType));
  return [...rows].sort((a, b) => (value(a) > value(b) ? factor : value(a) < value(b) ? -factor : 0));
}
