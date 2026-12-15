// Hub record actions (Apps Script setSubmissionStatus / approveMaterial / scheduleDemoInvite / resendConfirmationEmail /
// remindManager / getDemoStats). Pure helpers first, routes at the bottom.
import { cleanRecord, listRows, patchRows } from './db.js';
import { previewHubEmail, sendHubTemplate } from './hub-email.js';
import { buildProgress } from './reports.js';
import { getRuntimeEnv } from './runtime.js';
import { buildEvalSources, ccList, isEmail } from './settings.js';
import { requireSiteAccess } from './policy.js';

const lc = (value) => String(value || '').trim().toLowerCase();
export const DEFAULT_STATUSES = {
  demoRequests: ['Pending', 'Scheduled', 'Completed', 'Rejected'],
  materials: ['Received', 'Under review', 'Approved', 'Needs changes'],
  activities: ['Submitted', 'Reviewed', 'Flagged', 'Closed'],
};
export const CUSTOM_STATUSES = ['Submitted', 'Reviewed', 'Closed'];

/** Collection name for a form id / collection, plus the statuses it may take. */
export function hubStatusesFor(collection, form) {
  if (Array.isArray(form?.statuses) && form.statuses.length) return form.statuses.map(String);
  return DEFAULT_STATUSES[collection] || CUSTOM_STATUSES;
}

/** Same matrix as Settings → General: admins always, otherwise the role must be listed; canSendEmail=false blocks sending. */
export function canDo(settings, user, action) {
  if (!user) return false;
  if ((action === 'sendFeedbackEmail' || action === 'sendReminders' || action === 'resendEmail') && user.permissions?.canSendEmail === false) return false;
  if (user.role === 'admin') return true;
  const key = action === 'resendEmail' ? 'editStatus' : action;
  const roles = settings?.permissions?.[key] || ['admin', 'supervisor'];
  return roles.includes(user.role);
}

/** Is this hub record inside the user's site/ownership scope? */
export function rowInScope(user, row) {
  if (user.role === 'admin') return true;
  const site = lc(row.site);
  if (user.allowedSites?.length && !user.allowedSites.map(lc).includes(site)) return false;
  if (user.allowedLOBs?.length && row.lob && !user.allowedLOBs.map(lc).includes(lc(row.lob))) return false;
  if (['trainer', 'sr_trainer'].includes(user.role)) return lc(row.createdBy || row.submittedBy) === lc(user.email);
  if (user.site) return site === lc(user.site);
  return true;
}

/* ── Calendar invite (.ics) ── */
export const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export function validateSchedule({ date, time, endTime }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return 'Choose a valid date.';
  if (!TIME_RE.test(String(time || ''))) return 'Enter a valid start time.';
  if (!TIME_RE.test(String(endTime || ''))) return 'Enter a valid end time.';
  if (endTime <= time) return 'End time must be later than start time.';
  return '';
}
const icsEscape = (text) => String(text ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsFold = (line) => (line.length <= 73 ? line : `${line.slice(0, 73)}\r\n${icsFold(` ${line.slice(73)}`)}`);
const icsLocal = (date, time) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
const icsUtc = (when) => new Date(when).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function buildIcs({ uid, sequence = 0, title, description = '', date, time, endTime, timezone = 'Africa/Cairo', organizer, attendees = [], now = Date.now() }) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Training Portal//Demo Scheduling//EN', 'CALSCALE:GREGORIAN', 'METHOD:REQUEST',
    'BEGIN:VEVENT', `UID:${uid}`, `SEQUENCE:${sequence}`, `DTSTAMP:${icsUtc(now)}`,
    `DTSTART;TZID=${timezone}:${icsLocal(date, time)}`, `DTEND;TZID=${timezone}:${icsLocal(date, endTime)}`,
    `SUMMARY:${icsEscape(title)}`, `DESCRIPTION:${icsEscape(description)}`, 'STATUS:CONFIRMED',
    ...(organizer ? [`ORGANIZER;CN=${icsEscape('Training Team')}:mailto:${organizer}`] : []),
    ...attendees.map((email) => `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${email}`),
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return `${lines.map(icsFold).join('\r\n')}\r\n`;
}

/** Candidate and requester always receive the invite; extra To/Cc addresses are validated and de-duplicated. */
export function resolveInviteRecipients({ candidateEmail, requesterEmail, actorEmail, to, cc }) {
  const parse = (value, label) => {
    const out = [];
    for (const email of ccList(value)) out.push(email);
    for (const raw of String(value || '').split(/[;,]/).map((item) => item.trim()).filter(Boolean)) if (!isEmail(lc(raw))) throw new Error(`Invalid ${label} email address: ${raw}`);
    return out;
  };
  if (!isEmail(lc(candidateEmail))) throw new Error('The candidate email on this demo request is missing or invalid.');
  if (!isEmail(lc(requesterEmail))) throw new Error('The requester email on this demo request is missing or invalid, so the invite cannot be sent.');
  const toList = parse(to, 'To');
  if (!toList.includes(lc(candidateEmail))) toList.unshift(lc(candidateEmail));
  let ccList2 = parse(cc ?? [requesterEmail, actorEmail].filter(Boolean).join(','), 'Cc');
  if (!ccList2.includes(lc(requesterEmail))) ccList2.unshift(lc(requesterEmail));
  ccList2 = ccList2.filter((email) => !toList.includes(email));
  return { to: toList, cc: ccList2 };
}

/* ── Demo stats (Apps Script getDemoStats) ── */
const outcome = (pct) => (pct >= 76 ? 'Accepted' : pct >= 56 ? 'Re-demo' : 'Rejected');
export function computeDemoStats({ demoRequests = [], submissions = [] }) {
  const latest = new Map();
  for (const row of submissions) {
    const type = lc(row.assessmentType);
    const email = lc(row.trainerEmail);
    if ((type !== 'demo' && type !== 're-demo') || !email) continue;
    const time = new Date(row.timestamp || row.createdAt || 0).getTime() || 0;
    if (!latest.has(email) || time >= latest.get(email).time) latest.set(email, { time, result: outcome(Number(row.scorePct) || 0) });
  }
  const stats = { total: 0, accepted: 0, rejected: 0, redemo: 0, pending: 0 };
  for (const { result } of latest.values()) {
    stats.total += 1;
    if (result === 'Accepted') stats.accepted += 1; else if (result === 'Rejected') stats.rejected += 1; else stats.redemo += 1;
  }
  const seen = new Set();
  for (const request of demoRequests) {
    const email = lc(request.candidateEmail);
    if (!email || latest.has(email) || seen.has(email)) continue;
    seen.add(email); stats.total += 1; stats.pending += 1;
  }
  return stats;
}

/* ── Routes ── */
export function registerHubActionRoutes(app, h) {
  const { authRequired, originGuard, asyncRoute, objectBody, clearCache, structure, loadPortalSettings, loadTemplates, sendMail, fullUsers, visibleSubmissions } = h;

  async function loadHubRecord(req, res, requested) {
    const schema = await structure();
    const aliases = { demoRequest: 'demoRequests', material: 'materials', activities: 'activities' };
    const forms = schema.forms || [];
    const definition = forms.find((item) => aliases[item.id] === requested || item.collection === requested || item.id === requested || `custom_${item.id}` === requested);
    if (!definition) { res.status(404).json({ error: 'Unknown form collection.' }); return null; }
    const name = aliases[definition.id] || definition.collection || `custom_${definition.id}`;
    const rows = await listRows('hub_submissions', { collection: `eq.${name}`, id: `eq.${String(req.params.id).slice(0, 80)}` }, { limit: 1 });
    if (!rows[0]) { res.status(404).json({ error: 'Record not found.' }); return null; }
    const record = cleanRecord(rows[0]);
    if (!rowInScope(req.user, record)) { res.status(403).json({ error: 'You do not have access to this record.' }); return null; }
    if (record.site) requireSiteAccess(req.user, record.site);
    return { row: rows[0], record, form: definition, collection: name };
  }
  const save = async (found, patch) => {
    const data = { ...(found.row.data || {}), ...patch };
    await patchRows('hub_submissions', { id: `eq.${found.row.id}` }, { data, ...(patch.status ? { status: patch.status } : {}) });
    clearCache('hub:');
    return cleanRecord({ ...found.row, data, ...(patch.status ? { status: patch.status } : {}) });
  };
  const gate = async (req, res, action) => {
    if (canDo(await loadPortalSettings(), req.user, action)) return true;
    res.status(403).json({ error: 'You do not have permission to do this.' });
    return false;
  };
  const deps = { loadTemplates, sendMail };

  app.patch('/api/hub/:collection/:id/status', originGuard, authRequired(), asyncRoute(async (req, res) => {
    if (!(await gate(req, res, 'editStatus'))) return undefined;
    const found = await loadHubRecord(req, res, req.params.collection);
    if (!found) return undefined;
    const status = String(objectBody(req.body).status || '').trim();
    if (!hubStatusesFor(found.collection, found.form).includes(status)) return res.status(400).json({ error: 'Choose a valid status.' });
    return res.json({ row: await save(found, { status, statusUpdatedBy: req.user.email, statusUpdatedAt: new Date().toISOString() }) });
  }));

  app.post('/api/hub/materials/:id/approve', originGuard, authRequired(), asyncRoute(async (req, res) => {
    if (!(await gate(req, res, 'approveMaterials'))) return undefined;
    const found = await loadHubRecord(req, res, 'materials');
    if (!found) return undefined;
    const body = objectBody(req.body);
    const comment = String(body.comment || '').trim().slice(0, 2000);
    const sendEmail = body.sendEmail === true;
    if (sendEmail && !(await gate(req, res, 'sendFeedbackEmail'))) return undefined;
    let emailStatus = found.record.emailStatus || '';
    let sent = false;
    if (sendEmail) {
      const result = await sendHubTemplate({ key: 'materialApproved', data: { ...found.record, comment }, user: req.user, deps, overrides: { to: found.record.submittedBy || found.record.createdBy }, okStatus: 'OK - Approval Sent' });
      emailStatus = result.status; sent = result.sent;
    }
    const row = await save(found, { status: 'Approved', reviewComment: comment, reviewedBy: req.user.email, reviewedAt: new Date().toISOString(), ...(sendEmail ? { emailStatus } : {}) });
    return res.json({ row, email: sendEmail ? { status: emailStatus, sent, ...(sent ? {} : { warning: 'Approved, but the approval email was not sent.' }) } : null });
  }));

  app.get('/api/hub/:collection/:id/email-preview', authRequired(), asyncRoute(async (req, res) => {
    if (!(await gate(req, res, 'resendEmail'))) return undefined;
    const found = await loadHubRecord(req, res, req.params.collection);
    if (!found) return undefined;
    const key = found.form.postSubmit?.email;
    const preview = key ? await previewHubEmail({ key, data: found.record, user: req.user, deps }) : null;
    if (!preview) return res.status(400).json({ error: 'This form has no confirmation email.' });
    return res.json({ ...preview, key });
  }));

  app.post('/api/hub/:collection/:id/resend-email', originGuard, authRequired(), asyncRoute(async (req, res) => {
    if (!(await gate(req, res, 'resendEmail'))) return undefined;
    const found = await loadHubRecord(req, res, req.params.collection);
    if (!found) return undefined;
    const key = found.form.postSubmit?.email;
    if (!key) return res.status(400).json({ error: 'This form has no confirmation email.' });
    const body = objectBody(req.body);
    const to = lc(body.to || found.record.submittedBy);
    if (!isEmail(to)) return res.status(400).json({ error: 'Invalid recipient email.' });
    const overrides = { to, cc: ccList(body.cc), bcc: ccList(body.bcc), subject: body.subject };
    const result = await sendHubTemplate({ key, data: found.record, user: req.user, deps, overrides, okStatus: 'OK - Confirmation Resent' });
    const row = await save(found, { emailStatus: result.status });
    if (!result.sent) return res.status(result.status.startsWith('OFF') ? 409 : 502).json({ error: result.status.replace(/^(FAIL|SKIPPED|OFF) - (Email Failed: )?/, ''), row });
    return res.json({ row, to });
  }));

  app.post('/api/hub/demoRequests/:id/schedule', originGuard, authRequired(), asyncRoute(async (req, res) => {
    if (!(await gate(req, res, 'scheduleDemos'))) return undefined;
    const found = await loadHubRecord(req, res, 'demoRequests');
    if (!found) return undefined;
    const body = objectBody(req.body);
    const problem = validateSchedule(body);
    if (problem) return res.status(400).json({ error: problem });
    const description = String(body.description || '').trim();
    if (description.length > 10000) return res.status(400).json({ error: 'The invitation description is too long.' });
    const send = body.sendInvite !== false;
    const record = found.record;
    let recipients = { to: [], cc: [] };
    if (send) {
      if (!(await gate(req, res, 'sendReminders'))) return undefined;
      try {
        recipients = resolveInviteRecipients({ candidateEmail: record.candidateEmail, requesterEmail: record.submittedBy || record.createdBy, actorEmail: req.user.email, to: body.inviteTo, cc: body.inviteCc });
      } catch (error) { return res.status(400).json({ error: error.message }); }
    }
    const candidateName = String(body.candidateName || record.candidateName || '').trim().slice(0, 120)
      || String(record.candidateEmail || '').split('@')[0].replace(/[._+-]+/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
    const title = `Trainer Demo: ${record.site || '-'} - ${record.demoLob || '-'}`;
    let inviteStatus = 'Scheduled (no invite)';
    let warning;
    if (send) {
      const env = getRuntimeEnv();
      const sequence = Number(record.inviteSequence || 0) + (record.scheduledDate ? 1 : 0);
      const ics = buildIcs({ uid: `demo-${found.row.id}@training-portal`, sequence, title, description, date: body.date, time: body.time, endTime: body.endTime,
        timezone: env.PORTAL_TIMEZONE || 'Africa/Cairo',
        organizer: String(env.MAIL_FROM || '').match(/<([^>]+)>/)?.[1] || env.MAIL_FROM || undefined,
        attendees: [...recipients.to, ...recipients.cc] });
      const html = `<div style="font-family:Segoe UI,Arial,sans-serif"><h3>${title.replace(/</g, '&lt;')}</h3><p>${candidateName.replace(/</g, '&lt;')}, you are invited to a trainer demo on <strong>${body.date}</strong> from <strong>${body.time}</strong> to <strong>${body.endTime}</strong>.</p>${description ? `<p>${description.replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>` : ''}<p style="color:#806f69;font-size:12px">The calendar invitation is attached.</p></div>`;
      try {
        await sendMail({ to: recipients.to, ...(recipients.cc.length ? { cc: recipients.cc } : {}), subject: title, html, text: `${title}\n${body.date} ${body.time}-${body.endTime}`, icalEvent: { method: 'REQUEST', content: ics } });
        inviteStatus = `To: ${recipients.to.join(', ')}${recipients.cc.length ? ` | Cc: ${recipients.cc.join(', ')}` : ''}`;
      } catch (error) {
        inviteStatus = 'Scheduled (invite not sent)';
        warning = 'Scheduled, but the calendar invite could not be sent (mail server problem).';
        console.warn(`[mail] demo invite failed code=${error?.code || '-'} provider_code=${error?.responseCode || '-'}`);
      }
    }
    const row = await save(found, {
      status: 'Scheduled', scheduledDate: body.date, scheduledTime: body.time, scheduledEndTime: body.endTime, inviteStatus, candidateName,
      inviteTo: recipients.to.join(', '), inviteCc: recipients.cc.join(', '), inviteDescription: description,
      inviteSequence: Number(record.inviteSequence || 0) + (record.scheduledDate ? 1 : 0), scheduledBy: req.user.email,
    });
    return res.json({ row, invitedTo: recipients.to, invitedCc: recipients.cc, ...(warning ? { warning } : {}) });
  }));

  app.get('/api/stats/demo', authRequired(), asyncRoute(async (req, res) => {
    const users = await fullUsers();
    const submissions = await visibleSubmissions(req.user, users);
    const requests = (await listRows('hub_submissions', { collection: 'eq.demoRequests' }, { limit: 1000, order: 'created_at.desc' })).map(cleanRecord).filter((row) => rowInScope(req.user, row));
    res.json(computeDemoStats({ demoRequests: requests, submissions }));
  }));

  app.post('/api/reports/progress/remind', originGuard, authRequired(), asyncRoute(async (req, res) => {
    const settings = await loadPortalSettings();
    if (!canDo(settings, req.user, 'sendReminders')) return res.status(403).json({ error: 'You do not have permission to send reminders.' });
    const body = objectBody(req.body);
    const managerEmail = lc(body.managerEmail);
    if (!isEmail(managerEmail)) return res.status(400).json({ error: 'Manager email is required.' });
    const [users, rosterRows] = await Promise.all([fullUsers(), listRows('roster', {}, { limit: 500 }).then((rows) => rows.map(cleanRecord))]);
    const trainers = buildEvalSources({ users, roster: rosterRows, demoRequests: [], submissions: [], viewer: req.user }).trainers.filter((trainer) => lc(trainer.manager) === managerEmail);
    if (!trainers.length) return res.status(404).json({ error: 'No trainers of that manager are in your scope.' });
    const submissions = await visibleSubmissions({ ...req.user, role: 'admin' }, users);
    const progress = buildProgress({ trainers, submissions, settings, filters: { month: body.month } });
    const pending = progress.trainers.filter((trainer) => !trainer.fulfilled);
    const manager = users.find((user) => lc(user.email) === managerEmail);
    const managerName = manager?.name || progress.supervisors[0]?.managerName || managerEmail.split('@')[0];
    const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const rowsTable = `<table style="width:100%;border-collapse:collapse;margin-top:14px">${(pending.length ? pending : [{ trainerName: 'Status', tofDone: true, coachDone: true }]).map((t) => {
      const missing = [!t.tofDone && 'TOF', !t.coachDone && 'Coaching'].filter(Boolean).join(' + ');
      return `<tr><td style="padding:7px 12px;color:#806f69;font-size:13px;border-bottom:1px solid #f1e8e1;width:45%">${esc(t.trainerName || t.trainerEmail)}</td><td style="padding:7px 12px;font-size:14px;border-bottom:1px solid #f1e8e1">${esc(missing ? `${missing} pending` : 'All trainers fulfilled — thank you!')}</td></tr>`;
    }).join('')}</table>`;
    const data = { managerName, monthLabel: progress.monthLabel, pendingCount: pending.length, deadlineLabel: progress.deadline.label, rowsTable, submittedBy: managerEmail };
    const result = await sendHubTemplate({ key: 'reminder', data, user: { ...req.user, name: managerName }, deps, overrides: { to: managerEmail }, okStatus: 'OK - Reminder Sent' });
    if (!result.sent) return res.status(result.status.startsWith('OFF') ? 409 : 502).json({ error: result.status.replace(/^(FAIL|SKIPPED|OFF) - (Email Failed: )?/, ''), pending: pending.length });
    return res.json({ ok: true, pending: pending.length, to: managerEmail });
  }));
}
