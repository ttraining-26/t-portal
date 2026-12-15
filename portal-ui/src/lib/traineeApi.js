// Trainee room API. Trainees have no portal account: they sign in with room code + national ID and get a
// short-lived simulator session, kept in sessionStorage and sent as x-app-session.
const SIM_BASE = String((typeof import.meta !== 'undefined' && import.meta.env?.VITE_SIM_API)
  || 'https://opkngksoguwkliwtmztt.supabase.co/functions/v1/app-api').replace(/\/+$/, '');
const KEY = 'tp_trainee_token';

export const getTraineeToken = () => sessionStorage.getItem(KEY) || '';
export const setTraineeToken = (token) => (token ? sessionStorage.setItem(KEY, token) : sessionStorage.removeItem(KEY));

export async function traineeApi(action, payload = {}) {
  const token = getTraineeToken();
  const response = await fetch(SIM_BASE, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'x-app-session': token } : {}) },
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

export const ROOM_CODE_PATTERN = /^RM-[A-Z0-9]{4,12}$/;
export const NATIONAL_ID_PATTERN = /^\d{14}$/;

/** Reads a valid ?room=CODE invite from the URL, or ''. */
export function inviteRoomFromUrl(search = window.location.search) {
  const code = String(new URLSearchParams(search).get('room') || '').trim().toUpperCase();
  return ROOM_CODE_PATTERN.test(code) ? code : '';
}
