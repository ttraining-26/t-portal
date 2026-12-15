import { setViewAs, viewAsHeaders } from './lib/viewAs.js';
import { BEARER_MODE, apiUrl, authHeaders, setToken } from './lib/apiClient.js';

export async function api(path, options = {}) {
  const response = await fetch(apiUrl(path), {
    ...options,
    credentials: BEARER_MODE ? 'omit' : 'same-origin',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...viewAsHeaders(path),
      ...authHeaders(),
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (response.ok && result.token) setToken(result.token);
  if (path === '/auth/logout') setToken('');
  if (!response.ok) {
    if (response.status === 401) setToken('');
    if (result.code === 'VIEW_AS_UNKNOWN') { setViewAs(''); window.location.reload(); }
    const error = new Error(result.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.code = result.code;
    error.data = result;
    throw error;
  }
  return result;
}

export function titleCase(value = '') {
  return String(value).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function dateLabel(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
}
