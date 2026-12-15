// Pure helpers for the Settings area (access matrix, portal settings, email templates,
// schema builder) and the trainer/candidate pickers. Mirrors Config.gs / Code.gs / EmailTemplates.gs.
import { EMAIL_TEMPLATE_COMMON, EMAIL_TEMPLATE_DEFS } from './email-template-defs.js';

export const ROLE_LIST = ['admin', 'supervisor', 'site_supervisor', 'training_lead', 'sr_trainer', 'trainer'];
export const SITE_SCOPED_ROLES = ['training_lead', 'site_supervisor', 'sr_trainer'];
export const HUB_CARD_IDS = ['tof', 'demoRequest', 'material', 'activities', 'reports', 'rosterRequest', 'rosterReview', 'contactValidation', 'briefingDebrief'];
export const REPORT_TAB_IDS = ['dash', 'sub', 'siteAnalysis', 'progress', 'calib'];
export const DATA_SCOPES = ['global', 'site', 'team', 'own'];
export const PERMISSION_ACTIONS = ['editStatus', 'approveMaterials', 'scheduleDemos', 'sendReminders', 'sendFeedbackEmail'];
export const USER_PERMISSION_FLAGS = ['canViewAllData', 'canViewTeamData', 'canViewOwnDataOnly', 'canExportCSV', 'canManageUsers', 'canSubmitTOF', 'canSendEmail'];

export const normEmail = (value) => String(value || '').trim().toLowerCase();
export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

export function defaultPermissions() {
  return { canViewAllData: false, canViewTeamData: false, canViewOwnDataOnly: false, canExportCSV: false, canManageUsers: false, canSubmitTOF: true, canSendEmail: true };
}

export function normalizePermissionFlags(source) {
  const out = defaultPermissions();
  for (const flag of USER_PERMISSION_FLAGS) {
    const value = source?.[flag];
    out[flag] = flag === 'canSendEmail' ? value !== false : (value === undefined ? out[flag] : value === true);
  }
  return out;
}

export function normalizeList(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  return values.map((value) => String(value || '').trim())
    .filter((value) => value && value.length <= 120 && !seen.has(value.toLowerCase()) && seen.add(value.toLowerCase()));
}

/* ── Access & Layout ── */
export function defaultAccessConfig() {
  const v = (tof, demoRequest, material, activities, dash, sub, progress, calib, userManagement, rosterRequest, rosterReview) => ({
    tof, demoRequest, material, activities, dash, sub, siteAnalysis: dash, progress, calib, userManagement, rosterRequest, rosterReview, typing: true,
  });
  return {
    visibility: {
      admin: v(true, true, true, true, true, true, true, true, true, true, true),
      supervisor: v(true, true, true, true, true, true, true, true, true, true, true),
      site_supervisor: v(false, false, false, false, true, true, true, false, false, false, false),
      training_lead: v(true, true, true, true, true, true, true, false, false, true, false),
      sr_trainer: v(true, true, true, true, true, true, true, false, false, true, false),
      trainer: v(false, false, false, false, true, false, false, false, false, false, false),
    },
    dataScopes: { admin: 'global', supervisor: 'global', site_supervisor: 'site', training_lead: 'site', sr_trainer: 'team', trainer: 'own' },
    hubOrder: [...HUB_CARD_IDS],
    reportTabOrder: [...REPORT_TAB_IDS],
  };
}

export function dedupeOrder(saved, canonical) {
  const out = [];
  const seen = new Set();
  for (const id of saved || []) if (canonical.includes(id) && !seen.has(id)) { seen.add(id); out.push(id); }
  for (const id of canonical) if (!seen.has(id)) { seen.add(id); out.push(id); }
  return out;
}

// Admin can never be locked out by the matrix.
function enforceAccessGuards(config) {
  const allTrue = defaultAccessConfig().visibility.admin;
  config.visibility.admin = Object.fromEntries(Object.keys(allTrue).map((key) => [key, true]));
  config.dataScopes.admin = 'global';
  return config;
}

export function mergeAccessConfig(stored, extraHubIds = []) {
  const def = defaultAccessConfig();
  const hubIds = [...HUB_CARD_IDS, ...extraHubIds.filter((id) => !HUB_CARD_IDS.includes(id))];
  const config = { visibility: {}, dataScopes: {}, hubOrder: hubIds, reportTabOrder: def.reportTabOrder };
  for (const role of Object.keys(def.visibility)) {
    const incoming = stored?.visibility?.[role] || {};
    const merged = {};
    for (const key of Object.keys(def.visibility[role])) merged[key] = incoming[key] === undefined ? def.visibility[role][key] : Boolean(incoming[key]);
    for (const key of Object.keys(incoming)) if (merged[key] === undefined) merged[key] = Boolean(incoming[key]);
    config.visibility[role] = merged;
    const scope = stored?.dataScopes?.[role];
    config.dataScopes[role] = DATA_SCOPES.includes(scope) ? scope : def.dataScopes[role];
  }
  if (stored?.hubOrder?.length) config.hubOrder = dedupeOrder(stored.hubOrder, hubIds);
  if (stored?.reportTabOrder?.length) config.reportTabOrder = dedupeOrder(stored.reportTabOrder, REPORT_TAB_IDS);
  return enforceAccessGuards(config);
}

export function sanitizeAccessConfig(input, extraHubIds = []) {
  if (!input || typeof input.visibility !== 'object' || !input.visibility) throw new Error('Invalid access configuration.');
  const clean = mergeAccessConfig({
    visibility: input.visibility, dataScopes: input.dataScopes, hubOrder: input.hubOrder || [], reportTabOrder: input.reportTabOrder || [],
  }, extraHubIds);
  return clean;
}

/* ── General: targets, deadline, supervisor targets, action permissions ── */
export function defaultPortalSettings() {
  return {
    tofTarget: 1, coachingTarget: 1, deadlineDay: 25, supervisorTargets: {}, ccEmail: '',
    permissions: Object.fromEntries(PERMISSION_ACTIONS.map((action) => [action, ['admin', 'supervisor']])),
  };
}

export function mergePortalSettings(stored) {
  const def = defaultPortalSettings();
  const out = {
    tofTarget: Number(stored?.tofTarget) > 0 ? Number(stored.tofTarget) : def.tofTarget,
    coachingTarget: Number(stored?.coachingTarget) > 0 ? Number(stored.coachingTarget) : def.coachingTarget,
    deadlineDay: Number(stored?.deadlineDay) > 0 ? Math.min(28, Number(stored.deadlineDay)) : def.deadlineDay,
    supervisorTargets: stored?.supervisorTargets && typeof stored.supervisorTargets === 'object' ? stored.supervisorTargets : {},
    ccEmail: typeof stored?.ccEmail === 'string' ? stored.ccEmail : '',
    permissions: {},
  };
  for (const action of PERMISSION_ACTIONS) {
    const value = stored?.permissions?.[action];
    const roles = Array.isArray(value) ? value.filter((role) => ROLE_LIST.includes(role)) : [...def.permissions[action]];
    if (!roles.includes('admin')) roles.push('admin');
    out.permissions[action] = roles;
  }
  return out;
}

export function sanitizePortalSettings(input) {
  if (!input || typeof input !== 'object') throw new Error('Invalid settings.');
  const targets = {};
  for (const [email, value] of Object.entries(input.supervisorTargets || {})) {
    const key = normEmail(email);
    if (!isEmail(key)) continue;
    targets[key] = {
      tofTarget: Math.max(0, Number(value?.tofTarget) || 0),
      coachingTarget: Math.max(0, Number(value?.coachingTarget) || 0),
      cadence: ['weekly', 'monthly'].includes(value?.cadence) ? value.cadence : 'monthly',
    };
  }
  const cc = String(input.ccEmail || '').split(/[;,]/).map(normEmail).filter(isEmail);
  return mergePortalSettings({
    tofTarget: Number(input.tofTarget) || 1,
    coachingTarget: Number(input.coachingTarget) || 1,
    deadlineDay: Math.min(28, Number(input.deadlineDay) || 25),
    supervisorTargets: targets,
    ccEmail: [...new Set(cc)].join(', '),
    permissions: input.permissions,
  });
}

/* ── Emails ── */
export function renderTemplateText(text, vars) {
  return String(text ?? '').replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (match, key) => (vars?.[key] ?? ''));
}
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const textToHtml = (value) => escapeHtml(value).replace(/\r\n|\r|\n/g, '<br>');
export const ccList = (value) => [...new Set(String(value || '').split(/[;,]/).map(normEmail).filter(isEmail))];

export function emailTemplateBase(key) {
  const def = EMAIL_TEMPLATE_DEFS[key];
  if (!def) throw new Error('Unknown email type.');
  return { ...EMAIL_TEMPLATE_COMMON, subject: def.subject, title: def.title, lead: def.lead, extra: def.extra };
}

export function resolveEmailTemplate(key, stored) {
  const out = emailTemplateBase(key);
  const over = stored?.[key] || {};
  for (const field of Object.keys(out)) {
    if (over[field] !== undefined && over[field] !== null) out[field] = field === 'enabled' ? over[field] !== false : String(over[field]);
  }
  return out;
}

export function sanitizeEmailTemplate(raw, key) {
  const color = String(raw?.headerColor || '').trim();
  const def = EMAIL_TEMPLATE_DEFS[key];
  return {
    enabled: raw?.enabled !== false,
    subject: String(raw?.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 250) || def.subject,
    title: String(raw?.title || '').trim().slice(0, 200) || def.title,
    lead: String(raw?.lead || '').slice(0, 4000),
    extra: String(raw?.extra || '').slice(0, 4000),
    cc: ccList(raw?.cc).join(', '),
    bcc: ccList(raw?.bcc).join(', '),
    headerColor: /^#[0-9a-fA-F]{6}$/.test(color) ? color : EMAIL_TEMPLATE_COMMON.headerColor,
    signatureName: String(raw?.signatureName || '').trim().slice(0, 120),
    signatureTitle: String(raw?.signatureTitle || '').trim().slice(0, 120),
    buttonLabel: String(raw?.buttonLabel || '').trim().slice(0, 80),
  };
}

export function emailSampleVars(key) {
  const samples = {
    site: 'Teleperformance', candidateEmail: 'candidate@example.com', currentLob: 'Live Chat', demoLob: 'Ticketing',
    requestedDate: '2026-01-15', batchStart: '2026-02-01', title: 'Onboarding deck', materialType: 'Presentation (PPT)',
    lob: 'Live Chat', meetingType: 'Coaching', agentName: 'Sample Agent', trainerEmail: 'trainer@example.com',
    comment: 'Looks great.', name: 'Sample User', email: 'sample.user@example.com', initialPassword: '••••••••••', trainerName: 'Sample Trainer', date: '2026-01-15',
    managerName: 'Sample Manager', monthLabel: 'January 2026', pendingCount: '3', deadlineLabel: '10 days to day 25',
  };
  return { ...samples, key };
}

export function buildTemplatedEmail(key, vars, template, { rowsHtml = '', recipientName = '' } = {}) {
  const t = template;
  const extra = renderTemplateText(t.extra, vars);
  const rowsText = rowsHtml
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:td|tr|p|div)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(nbsp|amp|lt|gt|quot|#39|mdash);/g, (entity) => ({
      '&nbsp;': ' ',
      '&amp;': '&',
      '&lt;': '<',
      '&gt;': '>',
      '&quot;': '"',
      '&#39;': "'",
      '&mdash;': '-',
    })[entity] || entity)
    .replace(/[ \t]+\n/g, '\n')
    .trim();
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #e9ded6;border-radius:14px;overflow:hidden">` +
    `<div style="background:${escapeHtml(t.headerColor)};color:#fff;padding:22px 26px"><h2 style="margin:0;font-size:20px">${escapeHtml(renderTemplateText(t.title, vars))}</h2></div>` +
    `<div style="padding:24px 26px;color:#411517">` +
    (recipientName ? `<p style="margin:0 0 12px">Hello ${escapeHtml(recipientName)},</p>` : '') +
    `<p style="font-size:14px;line-height:1.6">${textToHtml(renderTemplateText(t.lead, vars))}</p>${rowsHtml}` +
    (extra ? `<p style="font-size:14px;line-height:1.6;margin-top:22px">${textToHtml(extra)}</p>` : '') +
    `<p style="margin-top:26px;font-size:13px">${escapeHtml(t.signatureName)}<br><span style="color:#806f69">${escapeHtml(t.signatureTitle)}</span></p>` +
    `</div></div>`;
  const text = [
    recipientName ? `Hello ${recipientName},` : '',
    renderTemplateText(t.title, vars),
    renderTemplateText(t.lead, vars),
    rowsText,
    extra,
    t.signatureName,
    t.signatureTitle,
  ].filter(Boolean).join('\n\n');
  return { enabled: t.enabled !== false, subject: renderTemplateText(t.subject, vars).replace(/[\r\n]+/g, ' ').trim(), html, text, cc: ccList(t.cc), bcc: ccList(t.bcc) };
}

/* ── Super Admin: schema builder ── */
const FIELD_TYPES = ['rating', 'yesno', 'select', 'multiselect', 'text', 'textarea', 'email', 'number', 'date', 'time', 'url'];

function sanitizeField(field, seen) {
  const id = String(field?.id || '').trim().replace(/[^A-Za-z0-9_]/g, '').slice(0, 60);
  if (!id || seen.has(id)) return null;
  seen.add(id);
  const type = FIELD_TYPES.includes(field.type) ? field.type : 'text';
  const out = { ...field, id, label: String(field.label || id).slice(0, 300), type };
  if (field.sub !== undefined) out.sub = String(field.sub).slice(0, 1000);
  if (field.group !== undefined) out.group = String(field.group).slice(0, 120);
  if (['select', 'multiselect'].includes(type)) {
    out.options = (Array.isArray(field.options) ? field.options : []).map((option) => String(typeof option === 'object' ? option.value ?? option.label : option).trim()).filter(Boolean).slice(0, 100);
  } else delete out.options;
  if (typeof field.required === 'boolean') out.required = field.required;
  if (typeof field.scored === 'boolean') out.scored = field.scored;
  return out;
}

export function sanitizeStructure(input, current) {
  if (!input || typeof input !== 'object') throw new Error('Invalid structure.');
  const strings = (list, label) => {
    const out = [...new Set((Array.isArray(list) ? list : []).map((item) => String(item || '').trim()).filter(Boolean))];
    if (!out.length) throw new Error(`At least one ${label} is required.`);
    return out.slice(0, 200);
  };
  const sites = strings(input.sites, 'site');
  const lobs = strings(input.lobs, 'LOB');
  const sections = {};
  const seen = new Set();
  for (const [key, fields] of Object.entries(input.sections || {})) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(key) || !Array.isArray(fields)) continue;
    sections[key] = fields.map((field) => sanitizeField(field, new Set())).filter(Boolean);
  }
  void seen;
  // The built-in evaluation routes must always exist so submissions keep validating.
  for (const key of Object.keys(current.sections || {})) if (!sections[key]) sections[key] = current.sections[key];
  const forms = (Array.isArray(input.forms) ? input.forms : []).filter((form) => form && /^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(String(form.id || ''))).map((form) => {
    const out = { ...form, id: String(form.id), label: String(form.label || form.id).slice(0, 120) };
    if (Array.isArray(form.fields)) { const ids = new Set(); out.fields = form.fields.map((field) => sanitizeField(field, ids)).filter(Boolean); }
    return out;
  });
  for (const base of current.forms || []) if (['tof', 'demoRequest', 'material', 'activities'].includes(base.id) && !forms.some((form) => form.id === base.id)) forms.push(base);
  const hiddenSites = (Array.isArray(input.hiddenSites) ? input.hiddenSites : []).map(String).filter((site) => sites.includes(site));
  const allowedModules = ['tof', 'demoRequest', 'material', 'activities', 'reports', 'dash', 'sub', 'siteAnalysis', 'progress', 'calib', 'userManagement', 'rosterRequest', 'rosterReview'];
  const hiddenModules = (Array.isArray(input.hiddenModules) ? input.hiddenModules : []).map(String).filter((id) => allowedModules.includes(id) || forms.some((form) => form.id === id));
  return { ...current, sites, lobs, sections, forms, hiddenSites, hiddenModules, version: Number(current.version || 0) + 1 };
}

/* ── Trainer / candidate pickers ── */
const lc = (value) => String(value || '').trim().toLowerCase();

function demoOutcome(pct) {
  if (!(pct >= 0) || pct === null) return '';
  return pct >= 76 ? 'Accepted' : pct >= 56 ? 'Re-demo' : 'Rejected';
}

/** Which trainers a viewer may pick. Admin / site 'All' / in-house supervisors see everyone. */
export function scopeTrainers(trainers, viewer) {
  if (!viewer || viewer.role === 'admin' || lc(viewer.site) === 'all' || viewer.allSites) return trainers;
  if (viewer.role === 'supervisor' && lc(viewer.scope) === 'in-house') return trainers;
  const allowed = (viewer.allowedSites || []).map(lc).filter(Boolean);
  const own = lc(viewer.site);
  let sites = allowed;
  if (own) sites = allowed.length && !allowed.includes(own) ? [] : [own];
  if (viewer.role === 'sr_trainer') return trainers.filter((trainer) => trainer.manager === lc(viewer.email));
  if (['site_supervisor', 'training_lead'].includes(viewer.role)) return trainers.filter((trainer) => sites.includes(lc(trainer.site)));
  // supervisors (and other roles): restricted only when a site or an allowed-sites list is set.
  if (!sites.length) return trainers;
  return trainers.filter((trainer) => sites.includes(lc(trainer.site)));
}

/**
 * users: profile objects; roster: roster rows (cleanRecord); demoRequests/submissions: cleanRecord rows.
 * Trainers = active users with role trainer + roster entries (deduped by email, user profile wins).
 */
export function buildEvalSources({ users, roster, demoRequests, submissions, viewer }) {
  const byEmail = new Map();
  const activeUsers = new Map(users.filter((user) => lc(user.status) === 'active' && user.email).map((user) => [lc(user.email), user]));
  for (const user of activeUsers.values()) {
    if (lc(user.role).replace(/[\s-]+/g, '_') !== 'trainer') continue;
    const managerEmail = lc(user.reportsToEmail || user.managerEmail);
    byEmail.set(lc(user.email), {
      email: lc(user.email), name: user.name || '', manager: managerEmail,
      managerName: activeUsers.get(managerEmail)?.name || user.managerName || '', site: user.site || '', lob: '', source: 'user',
    });
  }
  for (const row of roster) {
    const email = lc(row.trainerEmail || row.email);
    if (!email || lc(row.status) === 'inactive' || lc(row.status) === 'terminated' || byEmail.has(email)) continue;
    const managerEmail = lc(row.managerEmail);
    byEmail.set(email, {
      email, name: row.trainerName || row.name || '', manager: managerEmail,
      managerName: row.managerName || activeUsers.get(managerEmail)?.name || '', site: row.site || '', lob: row.lob || '', source: 'roster',
    });
  }
  const trainers = scopeTrainers([...byEmail.values()], viewer);
  trainers.sort((a, b) => String(a.name || a.email).localeCompare(String(b.name || b.email)));

  // Latest demo result per candidate.
  const latest = new Map();
  for (const row of submissions) {
    const type = lc(row.assessmentType);
    if (type !== 'demo' && type !== 're-demo') continue;
    const email = lc(row.trainerEmail);
    if (!email) continue;
    const time = new Date(row.timestamp || row.createdAt || 0).getTime() || 0;
    if (!latest.has(email) || time >= latest.get(email).time) {
      latest.set(email, { time, result: demoOutcome(Number(row.scorePct)), site: row.site || '', lob: row.lob || '' });
    }
  }
  const redemoPool = [...latest.entries()].filter(([, v]) => v.result === 'Rejected' || v.result === 'Re-demo')
    .map(([email, v]) => ({ email, site: v.site, demoLob: v.lob, currentLob: v.lob, result: v.result }));
  const demoPending = [];
  for (const request of demoRequests) {
    const candidate = String(request.candidateEmail || '').trim();
    if (!candidate || latest.get(lc(candidate))?.result) continue;
    const status = String(request.status || '').trim();
    if (['Pending', 'Scheduled', ''].includes(status)) {
      demoPending.push({ email: candidate, site: request.site || '', demoLob: request.demoLob || '', currentLob: request.currentLob || '', status, requestedDate: request.requestedDate ? String(request.requestedDate) : '' });
    }
  }
  return { trainers, demoPending, redemoPool };
}

export function hierarchyWouldCycle(profilesByEmail, email, managerEmail) {
  const visited = new Set();
  let parent = lc(managerEmail);
  while (parent) {
    if (parent === lc(email)) return true;
    if (visited.has(parent)) return true;
    visited.add(parent);
    parent = lc(profilesByEmail[parent]?.reportsToEmail);
  }
  return false;
}
