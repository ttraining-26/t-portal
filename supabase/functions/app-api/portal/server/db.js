import { getRuntimeEnv } from './runtime.js';

const TABLES = new Set([
  'users',
  'roster',
  'roster_requests',
  'submissions',
  'hub_submissions',
  'app_config',
]);

export class SupabaseError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'SupabaseError';
    this.status = status;
    this.details = details;
  }
}

function config() {
  const env = getRuntimeEnv();
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  // Supabase Edge Functions inject SUPABASE_SERVICE_ROLE_KEY themselves (secrets named SUPABASE_* cannot be set manually).
  const serviceKey = (env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_KEY are required for server-side portal data access.');
  }
  return { url, key: serviceKey };
}

function tablePath(table) {
  if (!TABLES.has(table)) throw new Error('Unsupported Supabase table.');
  return `/rest/v1/${table}`;
}

async function request(table, params, options = {}) {
  const { url, key } = config();
  const endpoint = new URL(`${url}${tablePath(table)}`);
  for (const [name, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== null) endpoint.searchParams.set(name, String(value));
  }

  const response = await fetch(endpoint, {
    method: options.method || 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(options.prefer ? { Prefer: options.prefer } : {}),
    },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let result;
  try {
    result = text ? JSON.parse(text) : null;
  } catch {
    result = text;
  }
  if (!response.ok) {
    const message = result && typeof result === 'object' ? result.message || result.details : result;
    throw new SupabaseError(`Supabase request failed (${response.status}): ${message || response.statusText}`, response.status, result);
  }
  return result;
}

export function cleanProfile(row) {
  if (!row) return null;
  const profile = { ...(row.data && typeof row.data === 'object' ? row.data : {}) };
  for (const key of ['email', 'name', 'role', 'site', 'scope', 'manager_email', 'status', 'updated_at']) {
    if (row[key] !== undefined) profile[key === 'manager_email' ? 'managerEmail' : key === 'updated_at' ? 'updatedAt' : key] = row[key];
  }
  profile.email = String(profile.email || '').trim().toLowerCase();
  profile.assessorTitle = String(profile.assessorTitle ?? profile.assessor_title ?? profile.title ?? '').trim();
  profile.title = profile.assessorTitle;
  delete profile.assessor_title;
  delete profile._auth;
  delete profile._id;
  return profile;
}

export function cleanRecord(row) {
  if (!row) return null;
  const data = row.data && typeof row.data === 'object' ? { ...row.data } : {};
  delete data._auth;
  delete data._id;
  return {
    ...data,
    id: String(row.id),
    ...(row.collection ? { collection: row.collection } : {}),
    ...(row.created_at ? { createdAt: row.created_at } : {}),
    ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
    ...(row.site !== undefined && data.site === undefined ? { site: row.site } : {}),
    ...(row.lob !== undefined && data.lob === undefined ? { lob: row.lob } : {}),
    ...(row.status !== undefined && data.status === undefined ? { status: row.status } : {}),
    ...(row.timestamp ? { timestamp: row.timestamp } : {}),
  };
}

export async function getUserRow(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;
  const rows = await request('users', {
    select: 'id,email,status,data',
    email: `eq.${normalized}`,
    limit: 10,
  });
  return rows.find((row) => String(row.email || '').trim().toLowerCase() === normalized) || null;
}

export async function getPermissionDocument(email) {
  const id = encodeURIComponent(String(email || '').trim().toLowerCase());
  const rows = await request('hub_submissions', {
    select: 'id,data',
    collection: 'eq.userPermissions',
    id: `eq.${decodeURIComponent(id)}`,
    limit: 1,
  });
  return rows?.[0]?.data && typeof rows[0].data === 'object' ? rows[0].data : null;
}

export async function listRows(table, filters = {}, { limit = 100, offset = 0, order = 'id.asc', select = '*' } = {}) {
  return request(table, {
    select,
    ...filters,
    order,
    limit: Math.max(1, Math.min(Number(limit) || 100, 500)),
    offset: Math.max(0, Number(offset) || 0),
  });
}

export async function countRows(table, filters = {}) {
  const { url, key } = config();
  const endpoint = new URL(`${url}${tablePath(table)}`);
  for (const [name, value] of Object.entries({ select: 'id', ...filters, limit: 1 })) {
    endpoint.searchParams.set(name, String(value));
  }
  const response = await fetch(endpoint, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact' },
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  if (!response.ok) throw new SupabaseError(`Supabase count failed (${response.status}): ${text}`, response.status, text);
  const range = response.headers.get('content-range') || '';
  const total = Number(range.split('/')[1]);
  return Number.isFinite(total) ? total : 0;
}

export async function insertRow(table, row) {
  const rows = await request(table, { select: '*' }, {
    method: 'POST',
    body: row,
    prefer: 'return=representation',
  });
  return rows?.[0] || null;
}

export async function patchRows(table, filters, body) {
  return request(table, filters, {
    method: 'PATCH',
    body,
    prefer: 'return=representation',
  });
}

export async function deleteRows(table, filters) {
  return request(table, filters, { method: 'DELETE', prefer: 'return=representation' });
}

export async function saveUserData(row, data) {
  if (!row?.id) throw new Error('Cannot update a user without a Supabase row id.');
  return patchRows('users', { id: `eq.${row.id}` }, {
    data,
    updated_at: new Date().toISOString(),
  });
}

export async function saveUserDataIfAuthMatches(row, data, guards) {
  if (!row?.id) throw new Error('Cannot update a user without a Supabase row id.');
  const filters = { id: `eq.${row.id}` };
  for (const [path, value] of Object.entries(guards)) filters[path] = `eq.${value}`;
  const rows = await request('users', filters, {
    method: 'PATCH',
    body: { data, updated_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  return Array.isArray(rows) && rows.length > 0;
}

export async function getPortalStructure() {
  const rows = await request('app_config', {
    select: 'id,data,version,updated_at',
    id: 'eq.portalStructure:main',
    limit: 1,
  });
  const row = rows?.[0];
  if (!row?.data || typeof row.data !== 'object') return null;
  return row.data;
}
