import { addDays, parseIso } from './dates.js';

function localDayBoundary(iso) {
  const parts = parseIso(iso);
  if (!parts) throw new TypeError('Date filters must use YYYY-MM-DD values.');
  return new Date(parts.year, parts.month - 1, parts.day).toISOString();
}

export function hubListQuery({ page = 1, pageSize = 25, search = '', filters = {} } = {}) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search) params.set('search', search);
  if (filters.site) params.set('site', filters.site);
  if (filters.demoLob) params.set('demoLob', filters.demoLob);
  if (filters.status) params.set('status', filters.status);
  if (filters.from) params.set('from', localDayBoundary(filters.from));
  if (filters.to) params.set('to', localDayBoundary(addDays(filters.to, 1)));
  return params.toString();
}
