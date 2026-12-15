// Hub confirmation emails (Apps Script buildConfirmationEmail_ / runPostSubmitHooks_ / etRows_).
// Never throws: the submission is already saved, mail problems only become an emailStatus string.
import { classifyMailError } from './mailer.js';
import { buildTemplatedEmail, resolveEmailTemplate } from './settings.js';

export const HUB_EMAIL_KEYS = ['demoRequest', 'material', 'activities'];
const TEMPLATE_KEYS = [...HUB_EMAIL_KEYS, 'materialApproved', 'reminder'];
const SEND_TIMEOUT_MS = 8000;

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const row = (label, value) => `<tr><td style="padding:7px 12px;color:#806f69;font-size:13px;border-bottom:1px solid #f1e8e1;width:38%">${esc(label)}</td>` +
  `<td style="padding:7px 12px;font-size:14px;border-bottom:1px solid #f1e8e1">${esc(value) || '&mdash;'}</td></tr>`;
const table = (rows) => `<table style="width:100%;border-collapse:collapse;margin-top:14px">${rows}</table>`;

/** Detail rows shown under the lead paragraph (same fields as Apps Script etRows_). */
export function hubEmailRows(key, v = {}) {
  if (key === 'demoRequest') {
    return table(row('Site Name', v.site) + row('Candidate Email', v.candidateEmail) + row('Candidate Current LOB', v.currentLob) +
      row('Tenure in Current LOB', `${v.tenure || '-'} Months`) + row('Requested Demo Date', v.requestedDate) +
      row('Demo LOB', v.demoLob) + row('Upcoming Batch Start Date', v.batchStart));
  }
  if (key === 'material') {
    const link = /^https?:\/\//i.test(String(v.file || '')) ? String(v.file) : '';
    return table(row('Site', v.site) + row('Material Type', v.materialType) + row('Title', v.title) + row('Related LOB', v.lob) + (v.fileName ? row('File name', v.fileName) : '') +
      (link ? `<tr><td style="padding:7px 12px;color:#806f69;font-size:13px">File</td><td style="padding:7px 12px;font-size:14px"><a href="${esc(link)}" style="color:#ff5900;font-weight:bold">View uploaded file</a></td></tr>` : row('File', v.file || 'Attached')));
  }
  if (key === 'materialApproved') {
    const link = /^https?:\/\//i.test(String(v.file || '')) ? String(v.file) : '';
    return table(row('Material Type', v.materialType) + row('Title', v.title) + (v.comment ? row('Reviewer Comment', v.comment) : '')) +
      (link ? `<p style="margin-top:20px;font-size:14px"><a href="${esc(link)}" style="color:#ff5900;font-weight:bold">View material</a></p>` : '');
  }
  if (key === 'reminder') return v.rowsTable || '';
  if (key === 'activities') {
    return table(row('Trainer Email', v.trainerEmail) + row('Site', v.site) + row('LOB', v.lob) + row('Agent Name', v.agentName) +
      row('Agent Email', v.agentEmail) + row('Meeting Type', v.meetingType) + (v.coachingType ? row('Coaching Type', v.coachingType) : ''));
  }
  return '';
}

/** Template variables = the submitted data plus portal metadata. */
export function hubEmailVars(data = {}, user = {}) {
  return { ...data, submitterEmail: data.submittedBy || user.email || '', submitterName: user.name || '', name: user.name || '' };
}

/** Resolves the saved template (falling back to defaults) and renders it. Returns null for forms without a hub email. */
export function buildHubConfirmation(key, data, storedTemplates, user = {}) {
  if (!TEMPLATE_KEYS.includes(key)) return null;
  const vars = hubEmailVars(data, user);
  return buildTemplatedEmail(key, vars, resolveEmailTemplate(key, storedTemplates), { rowsHtml: hubEmailRows(key, vars), recipientName: user.name || '' });
}

function safeFailure(error) {
  const { kind, message } = classifyMailError(error);
  if (kind === 'not_configured') return 'SKIPPED - Email is not configured on this server';
  if (kind === 'auth') return 'FAIL - Email Failed: the provider rejected its credentials';
  if (kind === 'rejected') return 'FAIL - Email Failed: the recipient or provider rejected the message';
  if (kind === 'timeout' || kind === 'connection') return 'FAIL - Email Failed: email provider unavailable';
  return `FAIL - Email Failed: ${kind === 'unknown' ? 'the message could not be sent' : message}`;
}

async function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'SEND_TIMEOUT' })), ms); });
  try { return await Promise.race([promise, timeout]); } finally { clearTimeout(timer); }
}

/** Preview of a template email for a record: who it would go to and what it says. Never sends. */
export async function previewHubEmail({ key, data, user, deps, to }) {
  const built = buildHubConfirmation(key, data, await deps.loadTemplates(), user);
  if (!built) return null;
  return { enabled: built.enabled, to: String(to ?? data.submittedBy ?? '').trim(), cc: built.cc, bcc: built.bcc, subject: built.subject, html: built.html };
}

/**
 * Generic template send. overrides: { to, cc, bcc, subject, extra } (cc/bcc arrays replace the template's lists).
 * okStatus is the text stored as emailStatus on success. Never throws.
 */
export async function sendHubTemplate({ key, data, user, deps, overrides = {}, okStatus = 'OK - Confirmation Sent', attachments = {} }) {
  try {
    const built = buildHubConfirmation(key, data, await deps.loadTemplates(), user);
    if (!built) return { status: 'SKIPPED - No template for this email', sent: false };
    if (!built.enabled) return { status: 'OFF - Email disabled in Email settings', sent: false };
    const to = String(overrides.to ?? data.submittedBy ?? user?.email ?? '').trim();
    if (!to) return { status: 'SKIPPED - No recipient', sent: false };
    const lcTo = to.toLowerCase();
    const cc = (overrides.cc ?? built.cc).filter((email) => email !== lcTo);
    const bcc = (overrides.bcc ?? built.bcc).filter((email) => email !== lcTo && !cc.includes(email));
    const subject = String(overrides.subject || built.subject).replace(/[\r\n]+/g, ' ').trim().slice(0, 250);
    await withTimeout(deps.sendMail({ to, subject, html: built.html, text: built.text, ...(cc.length ? { cc, replyTo: cc[0] } : {}), ...(bcc.length ? { bcc } : {}), ...attachments }), deps.timeoutMs ?? SEND_TIMEOUT_MS);
    return { status: okStatus, sent: true };
  } catch (error) {
    return { status: safeFailure(error), sent: false };
  }
}

/**
 * form: schema form definition; data: saved submission data; deps: { loadTemplates(), sendMail(message) }.
 * Returns { status, sent } where status is the same style of string Apps Script stores in `emailStatus`.
 */
export async function sendHubConfirmation({ form, data, user, deps }) {
  const key = form?.postSubmit?.email;
  if (!key) return { status: 'SKIPPED', sent: false };
  if (!HUB_EMAIL_KEYS.includes(key)) return { status: 'SKIPPED - No confirmation template for this form', sent: false };
  return sendHubTemplate({ key, data, user, deps });
}
