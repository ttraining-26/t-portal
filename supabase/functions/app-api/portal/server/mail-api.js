// HTTPS email delivery (Resend). Credentials are read only by the server.
//   RESEND_API_KEY – Resend API key (secret; never commit)
//   MAIL_FROM      – verified sender, e.g. "Training Team <training@your-domain>"
import { Buffer } from 'node:buffer';
import { getRuntimeEnv } from './runtime.js';

const RESEND_URL = 'https://api.resend.com';

export function apiMailConfig(env = getRuntimeEnv()) {
  const key = String(env.RESEND_API_KEY || '').trim();
  const from = String(env.MAIL_FROM || '').trim();
  return { enabled: Boolean(key && from), key, from };
}

const list = (value) => (Array.isArray(value) ? value : String(value || '').split(/[;,]/)).map((item) => String(item).trim()).filter(Boolean);

/** nodemailer-style message -> Resend request body. */
export function buildResendPayload(message, from) {
  const body = { from, to: list(message.to), subject: String(message.subject || '').slice(0, 250) };
  if (message.html) body.html = String(message.html);
  if (message.text) body.text = String(message.text);
  const cc = list(message.cc); if (cc.length) body.cc = cc;
  const bcc = list(message.bcc); if (bcc.length) body.bcc = bcc;
  const replyTo = list(message.replyTo); if (replyTo.length) body.reply_to = replyTo;
  const attachments = [];
  if (message.icalEvent?.content) {
    attachments.push({ filename: 'invite.ics', content: Buffer.from(String(message.icalEvent.content)).toString('base64'), content_type: `text/calendar; charset=utf-8; method=${message.icalEvent.method || 'REQUEST'}` });
  }
  if (attachments.length) body.attachments = attachments;
  return body;
}

/** Errors carry nodemailer-compatible codes so classifyMailError() keeps working. */
export function apiError(status, detail = '') {
  const error = new Error(`Email API responded ${status}`);
  error.response = String(detail).slice(0, 200);
  if (status === 401 || status === 403) { error.code = 'EAUTH'; error.responseCode = 535; } else if (status === 422 || status === 400) { error.code = 'EENVELOPE'; error.responseCode = 550; } else error.code = 'ECONNRESET';
  return error;
}

async function call(path, init, { fetchImpl = fetch, key, timeoutMs = 10000 }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(`${RESEND_URL}${path}`, { ...init, signal: controller.signal, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } });
  } catch (error) {
    throw Object.assign(new Error('Email API request failed'), { code: error?.name === 'AbortError' ? 'ETIMEDOUT' : 'ENOTFOUND' });
  } finally { clearTimeout(timer); }
}

export async function sendViaResend(message, { env = getRuntimeEnv(), fetchImpl } = {}) {
  const config = apiMailConfig(env);
  if (!config.enabled) throw Object.assign(new Error('HTTPS email is not configured. Set RESEND_API_KEY and MAIL_FROM.'), { code: 'EMAIL_NOT_CONFIGURED' });
  const response = await call('/emails', { method: 'POST', body: JSON.stringify(buildResendPayload(message, config.from)) }, { fetchImpl, key: config.key });
  if (!response.ok) throw apiError(response.status, await response.text().catch(() => ''));
  const result = await response.json().catch(() => ({}));
  return { messageId: result.id || '', accepted: list(message.to) };
}

/** Confirms the key without sending: a full key can list domains; a send-only key answers "restricted", which is still valid. */
export async function verifyResend({ env = getRuntimeEnv(), fetchImpl } = {}) {
  const config = apiMailConfig(env);
  const response = await call('/domains', { method: 'GET' }, { fetchImpl, key: config.key });
  if (response.ok) return true;
  const text = await response.text().catch(() => '');
  if (response.status === 401 && /restricted/i.test(text)) return true;
  throw apiError(response.status, text);
}
