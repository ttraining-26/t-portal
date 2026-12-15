// How the browser reaches the API.
//  - Same origin (npm run dev / Node host): "/api/..." with the HttpOnly session cookie.
//  - Static host (GitHub Pages): VITE_API_BASE points at the Supabase Edge Function; the session token is a bearer token kept for the tab only.
const configuredBase = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE) || '';
const rawBase = configuredBase || (import.meta.env?.DEV
  ? ''
  : 'https://opkngksoguwkliwtmztt.supabase.co/functions/v1/app-api/portal');
export const API_BASE = String(rawBase).trim().replace(/\/+$/, '');
export const BEARER_MODE = Boolean(API_BASE);
const KEY = 'tp_token';

export const getToken = () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setToken = (token) => { try { if (token) sessionStorage.setItem(KEY, token); else sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } };

export const apiUrl = (path) => `${API_BASE}/api${path}`;

export function authHeaders(token = getToken(), bearer = BEARER_MODE) {
  if (!bearer) return {};
  return { 'X-Auth-Mode': 'bearer', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}
