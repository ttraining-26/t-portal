// Typing simulator API. One login: it is called with the Training Portal's own session token.
import { getToken } from './apiClient.js';

const SIM_BASE = String((typeof import.meta !== 'undefined' && import.meta.env?.VITE_SIM_API)
  || 'https://opkngksoguwkliwtmztt.supabase.co/functions/v1/app-api').replace(/\/+$/, '');

export async function simApi(action, payload = {}) {
  const response = await fetch(SIM_BASE, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ action, ...payload }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return result;
}

/** Invite links always point at the single root URL; it forwards ?room= to the trainee join flow. */
export function inviteUrl(roomCode, location = window.location) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomCode);
  return url.toString();
}
