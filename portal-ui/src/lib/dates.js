// Calendar-date helpers. Dates are plain 'YYYY-MM-DD' strings so no timezone shifts can happen.
const pad = (value) => String(value).padStart(2, '0');
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const toIso = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;

export function parseIso(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function todayIso(now = new Date()) {
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDays(iso, amount) {
  const parts = parseIso(iso);
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + amount));
  return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** Shifts a {year, month} pair (month 1-12) by whole months. */
export function addMonths({ year, month }, amount) {
  const index = year * 12 + (month - 1) + amount;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Six weeks of cells (Sunday first) for a month: [{ iso, day, inMonth }]. */
export function monthGrid(year, month) {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const start = addDays(toIso(year, month, 1), -firstWeekday);
  return Array.from({ length: 42 }, (_, index) => {
    const iso = addDays(start, index);
    const parts = parseIso(iso);
    return { iso, day: parts.day, inMonth: parts.month === month };
  });
}

export function formatIso(iso) {
  const parts = parseIso(iso);
  return parts ? `${MONTHS[parts.month - 1].slice(0, 3)} ${parts.day}, ${parts.year}` : '';
}

export function formatRange({ from, to } = {}) {
  if (!from && !to) return '';
  if (from && to && from !== to) return `${formatIso(from)} – ${formatIso(to)}`;
  return formatIso(from || to);
}

export const inRange = (iso, from, to) => (!from || iso >= from) && (!to || iso <= to);

export const RANGE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'last7', label: 'Last 7 days' },
  { id: 'last30', label: 'Last 30 days' },
  { id: 'thisMonth', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
];

export function presetRange(id, today = todayIso()) {
  const { year, month } = parseIso(today);
  if (id === 'today') return { from: today, to: today };
  if (id === 'last7') return { from: addDays(today, -6), to: today };
  if (id === 'last30') return { from: addDays(today, -29), to: today };
  if (id === 'thisMonth') return { from: toIso(year, month, 1), to: today };
  if (id === 'lastMonth') {
    const previous = addMonths({ year, month }, -1);
    return { from: toIso(previous.year, previous.month, 1), to: toIso(previous.year, previous.month, daysInMonth(previous.year, previous.month)) };
  }
  return { from: '', to: '' };
}

/** Local calendar day of an ISO timestamp or date string, as 'YYYY-MM-DD' ('' if unreadable). */
export function dayOf(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : todayIso(date);
}
