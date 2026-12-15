// Google Drive upload for Material Submission (Apps Script used DriveApp). Uses a service account:
//   GOOGLE_SERVICE_ACCOUNT_JSON  – the key JSON (or base64 of it)
//   DRIVE_MATERIALS_FOLDER_ID    – a Drive folder shared with the service account as Editor
// Without both, upload is reported as unavailable and users paste a Drive link instead.
import { Buffer } from 'node:buffer';
import { createSign } from 'node:crypto';
import { getRuntimeEnv } from './runtime.js';

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'com', 'scr', 'msi', 'js', 'jse', 'vbs', 'ps1', 'sh', 'jar', 'dll', 'apk']);
let tokenCache = { value: '', exp: 0 };

export function driveConfig(env = getRuntimeEnv()) {
  const folderId = String(env.DRIVE_MATERIALS_FOLDER_ID || '').trim();
  let account = null;
  const raw = String(env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (raw) {
    try { account = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')); } catch { account = null; }
  }
  const ok = Boolean(folderId && account?.client_email && account?.private_key);
  return { enabled: ok, folderId, clientEmail: ok ? account.client_email : '', privateKey: ok ? String(account.private_key).replace(/\\n/g, '\n') : '' };
}

export function safeFileName(name) {
  const cleaned = String(name || 'material').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/^\.+/, '').trim().slice(0, 150);
  return cleaned || 'material';
}

export function validateUpload({ name, size }) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) return 'This file type is not allowed.';
  if (!size) return 'The file is empty.';
  if (size > MAX_UPLOAD_BYTES) return 'The file is larger than 25 MB.';
  return '';
}

const b64url = (input) => Buffer.from(input).toString('base64url');
export function buildAssertion(config, now = Date.now()) {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const iat = Math.floor(now / 1000);
  const claims = b64url(JSON.stringify({ iss: config.clientEmail, scope: 'https://www.googleapis.com/auth/drive.file', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }));
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(config.privateKey, 'base64url');
  return `${header}.${claims}.${signature}`;
}

async function accessToken(config, fetchImpl) {
  if (tokenCache.value && tokenCache.exp > Date.now() + 60000) return tokenCache.value;
  const response = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: buildAssertion(config) }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) throw Object.assign(new Error('Google rejected the service account credentials.'), { status: 502 });
  tokenCache = { value: body.access_token, exp: Date.now() + (Number(body.expires_in) || 3600) * 1000 };
  return tokenCache.value;
}

export function multipartBody({ name, mimeType, folderId, description }, buffer, boundary) {
  const meta = JSON.stringify({ name, parents: [folderId], description });
  return Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    buffer, Buffer.from(`\r\n--${boundary}--`),
  ]);
}

/** Uploads a buffer into the materials folder; returns { id, name, url }. */
export async function uploadToDrive({ name, mimeType, buffer, description }, { config = driveConfig(), fetchImpl = fetch } = {}) {
  if (!config.enabled) throw Object.assign(new Error('Google Drive upload is not configured on this server.'), { status: 501 });
  const token = await accessToken(config, fetchImpl);
  const boundary = `tp${Date.now().toString(36)}`;
  const body = multipartBody({ name: safeFileName(name), mimeType: String(mimeType || 'application/octet-stream').slice(0, 120), folderId: config.folderId, description }, buffer, boundary);
  const response = await fetchImpl('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.id) throw Object.assign(new Error(response.status === 404 ? 'The Drive folder was not found or is not shared with the service account.' : 'Google Drive rejected the upload.'), { status: 502 });
  return { id: result.id, name: result.name, url: result.webViewLink || `https://drive.google.com/file/d/${result.id}/view` };
}

/** Accepts Drive/Docs share links or any https link; rejects everything else (javascript:, data:, http). */
export function normalizeFileLink(value) {
  const text = String(value || '').trim();
  if (!text) return { ok: false, error: 'A file link is required.' };
  let url;
  try { url = new URL(text); } catch { return { ok: false, error: 'Enter a full link starting with https://' }; }
  if (url.protocol !== 'https:') return { ok: false, error: 'Only secure https:// links are accepted.' };
  return { ok: true, url: url.toString(), drive: /(^|\.)(drive|docs)\.google\.com$/i.test(url.hostname) };
}
