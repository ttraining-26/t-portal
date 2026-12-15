// Settings / user-administration / picker routes. Registered from index.js so that every route
// shares the same authentication, origin guard, caching and role rules.
import { cleanProfile, cleanRecord, deleteRows, getUserRow, insertRow, listRows, patchRows, saveUserData } from './db.js';
import { recordInScope } from './policy.js';
import { registerHubActionRoutes } from './hub-actions.js';
import { appBaseUrl } from './runtime.js';
import { buildCalibration, buildProgress, canViewCalibration, normalizeScopeName } from './reports.js';
import { RuleError, authorizeUserWrite, buildUserProfile, normalizeRole, pickTitle } from './user-rules.js';
import { issueAdminResetCode, issueInitialPassword, passwordAudit, requestPasswordReset } from './auth.js';
import { sendPortalEmail, verifyMailer } from './mailer.js';
import { EMAIL_TEMPLATE_DEFS } from './email-template-defs.js';
import { normalizeStructure } from './structure.js';
import { getPortalStructure } from './db.js';
import {
  ROLE_LIST, SITE_SCOPED_ROLES, buildEvalSources, buildTemplatedEmail, defaultAccessConfig, emailSampleVars, hierarchyWouldCycle,
  isEmail, mergeAccessConfig, mergePortalSettings, normEmail, normalizeList, normalizePermissionFlags,
  resolveEmailTemplate, sanitizeAccessConfig, sanitizeEmailTemplate, sanitizePortalSettings, sanitizeStructure,
} from './settings.js';

const PERM_COLLECTION = 'userPermissions';
const lc = (value) => String(value || '').trim().toLowerCase();

function requireUserMutationScope(actor, target) {
  if (actor.role === 'admin') return;
  if (!actor.site || lc(target?.site) !== lc(actor.site) || target?.role === 'admin') {
    const error = new Error('You can only manage non-admin users at your own site.');
    error.status = 403;
    throw error;
  }
}

export async function getConfigDoc(id) {
  const rows = await listRows('app_config', { id: `eq.${id}` }, { limit: 1 });
  return rows[0]?.data && typeof rows[0].data === 'object' ? { data: rows[0].data, version: Number(rows[0].version || 0) } : { data: null, version: 0 };
}

async function saveConfigDoc(id, data) {
  const existing = await getConfigDoc(id);
  const body = { data, version: existing.version + 1, updated_at: new Date().toISOString() };
  if (existing.data) await patchRows('app_config', { id: `eq.${id}` }, body);
  else await insertRow('app_config', { id, ...body });
}

export async function loadAccessConfig(structure) {
  const { data } = await getConfigDoc('accessConfig:main');
  return mergeAccessConfig(data, (structure?.forms || []).map((form) => form.id));
}

export async function loadPortalSettings() {
  return mergePortalSettings((await getConfigDoc('portalSettings:main')).data);
}

export async function loadTemplates() {
  return (await getConfigDoc('emailTemplates:main')).data?.templates || {};
}

async function permissionDocs() {
  const rows = await listRows('hub_submissions', { collection: `eq.${PERM_COLLECTION}` }, { limit: 500, select: 'id,data' });
  return new Map(rows.map((row) => [lc(row.data?.email || decodeURIComponent(String(row.id))), { id: row.id, data: row.data && typeof row.data === 'object' ? row.data : {} }]));
}

async function savePermissionDoc(email, data) {
  const rows = await listRows('hub_submissions', { collection: `eq.${PERM_COLLECTION}`, id: `eq.${email}` }, { limit: 1, select: 'id' });
  const body = { data: { ...data, email } };
  if (rows[0]) await patchRows('hub_submissions', { collection: `eq.${PERM_COLLECTION}`, id: `eq.${email}` }, body);
  else await insertRow('hub_submissions', { id: email, collection: PERM_COLLECTION, ...body });
}

async function fullUsers() {
  const [rows, docs] = await Promise.all([listRows('users', {}, { limit: 500, order: 'name.asc' }), permissionDocs()]);
  const users = rows.map((row) => {
    const profile = cleanProfile(row);
    const doc = docs.get(lc(profile.email))?.data || {};
    profile.role = normalizeRole(profile.role) || String(profile.role || '').trim().toLowerCase();
    return {
      ...profile,
      team: String(doc.team || profile.team || profile.scope || profile.site || '').trim(),
      reportsToEmail: lc(doc.reportsToEmail || profile.reportsToEmail || profile.managerEmail),
      permissions: normalizePermissionFlags(doc.permissions ? doc.permissions : { canManageUsers: profile.role === 'admin' }),
      allowedSites: normalizeList(doc.allowedSites),
      allowedLOBs: normalizeList(doc.allowedLOBs),
    };
  });
  const byEmail = new Map(users.map((user) => [lc(user.email), user]));
  for (const user of users) user.reportsToName = byEmail.get(user.reportsToEmail)?.name || user.managerName || '';
  return users;
}

async function otherUserManagerExists(excludeEmail) {
  return (await fullUsers()).some((user) => lc(user.email) !== lc(excludeEmail) && lc(user.status) === 'active' &&
    (user.role === 'admin' || user.permissions.canManageUsers));
}

function appOrigin(req) {
  return appBaseUrl(`${req.protocol}://${req.get('host')}`);
}

async function sendTemplated(key, to, vars, { recipientName = '', rowsHtml = '' } = {}) {
  const template = resolveEmailTemplate(key, await loadTemplates());
  const built = buildTemplatedEmail(key, vars, template, { recipientName, rowsHtml });
  if (!built.enabled) {
    const error = new Error(`The "${EMAIL_TEMPLATE_DEFS[key].label}" email is turned off in Settings → Emails.`);
    error.status = 409;
    throw error;
  }
  await sendPortalEmail({ to, subject: built.subject, html: built.html, text: built.text, ...(built.cc.length ? { cc: built.cc } : {}), ...(built.bcc.length ? { bcc: built.bcc } : {}) });
}
export { sendTemplated };

function parseManagerReference(record, usersByName, activeEmails, importEmails) {
  if (!record.managerProvided) return { skip: true };
  let managerEmail = lc(record.managerEmail);
  let managerName = String(record.managerName || '').trim();
  const nameKey = managerName.toLowerCase().replace(/\s+/g, ' ');
  const root = /^(top manager|root leader|no manager)$/;
  if (root.test(nameKey) || root.test(managerEmail)) return { email: '', name: managerName || managerEmail };
  if (!managerEmail && managerName && isEmail(managerName)) managerEmail = lc(managerName);
  if (!managerEmail && managerName) {
    const matches = usersByName.get(nameKey) || [];
    if (matches.length > 1) return { error: `Manager name "${managerName}" is ambiguous; use Manager Email.` };
    if (!matches.length) return { error: `Manager "${managerName}" was not found; use an existing user email or include them in this import.` };
    managerEmail = matches[0];
  }
  if (managerEmail && !isEmail(managerEmail)) return { error: 'Invalid manager email.' };
  if (managerEmail && !activeEmails.has(managerEmail) && !importEmails.has(managerEmail)) return { error: `Manager email "${managerEmail}" was not found as an active user.` };
  return { email: managerEmail, name: managerName };
}

export function registerAdminRoutes(app, h) {
  const { authRequired, adminOnly, userManagerOnly, originGuard, asyncRoute, objectBody, clearCache, structure, assessorTitles } = h;

  /* ── Pickers: trainers (with emails), candidates, managers, user directory ── */
  app.get('/api/eval-sources', authRequired(), asyncRoute(async (req, res) => {
    const [users, roster, demoRequests, submissions] = await Promise.all([
      fullUsers(),
      listRows('roster', {}, { limit: 500, order: 'trainer_name.asc' }).then((rows) => rows.map(cleanRecord)),
      listRows('hub_submissions', { collection: 'eq.demoRequests' }, { limit: 500, order: 'created_at.desc' }).then((rows) => rows.map(cleanRecord)),
      listRows('submissions', { assessment_type: 'in.(Demo,Re-demo)' }, { limit: 500, order: 'timestamp.desc' }).then((rows) => rows.map(cleanRecord)),
    ]);
    res.json(buildEvalSources({ users, roster, demoRequests, submissions, viewer: req.user }));
  }));

  app.get('/api/managers', authRequired(), asyncRoute(async (req, res) => {
    const users = await fullUsers();
    res.json({ rows: users.filter((user) => lc(user.status) === 'active' && user.role === 'training_lead').map((user) => ({ email: user.email, name: user.name, site: user.site, role: user.role })) });
  }));

  app.get('/api/directory', authRequired(), asyncRoute(async (req, res) => {
    const users = (await fullUsers()).filter((user) => lc(user.status) === 'active');
    const limited = ['site_supervisor', 'training_lead', 'sr_trainer', 'trainer'].includes(req.user.role);
    const rows = users.filter((user) => !limited || !req.user.site || lc(user.site) === lc(req.user.site) || lc(user.email) === lc(req.user.email))
      .map((user) => ({ email: user.email, name: user.name, role: user.role, site: user.site, managerEmail: user.reportsToEmail, managerName: user.reportsToName }));
    res.json({ rows });
  }));

  /* ── Reports: Calibration & Progress ── */
  async function reportAccess(req, res, tab) {
    const access = await loadAccessConfig(await structure());
    const hidden = (await structure()).hiddenModules || [];
    const allowed = hidden.includes(tab) ? false : req.user.role === 'admin' || access.visibility?.[req.user.role]?.[tab] !== false;
    if (!allowed) { res.status(403).json({ error: 'This report is not available to your role.' }); return false; }
    return true;
  }
  async function visibleSubmissions(user, users) {
    const team = user.role === 'supervisor' && user.permissions?.canViewTeamData
      ? users.filter((item) => lc(item.reportsToEmail) === lc(user.email)).map((item) => lc(item.email)) : [];
    const rows = (await listRows('submissions', {}, { limit: 1000, order: 'timestamp.desc' })).map(cleanRecord);
    return rows.filter((row) => recordInScope(row, user, team));
  }
  app.get('/api/reports/calibration', authRequired(), asyncRoute(async (req, res) => {
    if (!canViewCalibration(req.user)) return res.status(403).json({ error: 'Calibration is available to In-House users only.' });
    if (!(await reportAccess(req, res, 'calib'))) return undefined;
    const [users, schema] = await Promise.all([fullUsers(), structure()]);
    const scopeByEmail = Object.fromEntries(users.map((item) => [lc(item.email), normalizeScopeName(item.scope)]));
    const submissions = await visibleSubmissions(req.user, users);
    const q = req.query;
    return res.json(buildCalibration({ submissions, scopeByEmail, sections: schema.sections, filters: { mode: q.mode, month: q.month, site: q.site, assessor: q.assessor } }));
  }));
  app.get('/api/reports/progress', authRequired(), asyncRoute(async (req, res) => {
    if (!['admin', 'supervisor', 'site_supervisor', 'training_lead', 'sr_trainer'].includes(req.user.role)) return res.status(403).json({ error: 'Your role cannot view progress.' });
    if (!(await reportAccess(req, res, 'progress'))) return undefined;
    const [users, schema, settings, rosterRows] = await Promise.all([
      fullUsers(), structure(), loadPortalSettings(),
      listRows('roster', {}, { limit: 500 }).then((rows) => rows.map(cleanRecord)),
    ]);
    const hiddenSites = new Set((schema.hiddenSites || []).map(lc));
    const sources = buildEvalSources({ users, roster: rosterRows, demoRequests: [], submissions: [], viewer: req.user });
    const trainers = sources.trainers.filter((t) => !hiddenSites.has(lc(t.site)));
    const submissions = await visibleSubmissions({ ...req.user, role: 'admin' }, users); // counts are by the manager's own filings, regardless of the viewer's data scope
    const q = req.query;
    return res.json(buildProgress({ trainers, submissions, settings, filters: { month: q.month, site: q.site, managerEmail: q.managerEmail }, viewerEmail: req.user.email, lockToOwn: req.user.role === 'training_lead' }));
  }));

  registerHubActionRoutes(app, { ...h, loadPortalSettings, loadTemplates, sendMail: sendPortalEmail, fullUsers, visibleSubmissions });

  /* ── Users (full list with permissions, team and reporting line) ── */
  app.get('/api/users/all', authRequired(), userManagerOnly, asyncRoute(async (req, res) => {
    const users = await fullUsers();
    res.json({ rows: req.user.role === 'admin'
      ? users
      : users.filter((user) => lc(user.site) === lc(req.user.site) && Boolean(req.user.site)) });
  }));

  app.put('/api/users/:email/permissions', originGuard, authRequired(), userManagerOnly, asyncRoute(async (req, res) => {
    const email = normEmail(req.params.email);
    const row = await getUserRow(email);
    if (!row) return res.status(404).json({ error: 'User not found.' });
    const profile = cleanProfile(row);
    requireUserMutationScope(req.user, profile);
    const body = objectBody(req.body);
    const incoming = objectBody(body.permissions);
    const flags = {};
    for (const flag of ['canViewAllData', 'canViewTeamData', 'canViewOwnDataOnly', 'canExportCSV', 'canManageUsers', 'canSubmitTOF', 'canSendEmail']) {
      if (typeof incoming[flag] !== 'boolean') return res.status(400).json({ error: `Invalid permission value for ${flag}.` });
      flags[flag] = incoming[flag];
    }
    const docs = await permissionDocs();
    const existing = docs.get(email)?.data || {};
    const wasManager = existing.permissions?.canManageUsers === true || (!existing.permissions && cleanProfile(row).role === 'admin');
    if (flags.canManageUsers !== wasManager && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only an admin can change who may manage users.' });
    }
    const allowedSites = normalizeList(body.allowedSites);
    if (req.user.role !== 'admin') {
      if (flags.canViewAllData || allowedSites.some((site) => lc(site) !== lc(req.user.site))) {
        return res.status(403).json({ error: 'You cannot grant access beyond your own site.' });
      }
    }
    if (email === req.user.email && !flags.canManageUsers && req.user.role !== 'admin' && !(await otherUserManagerExists(email))) {
      return res.status(400).json({ error: 'At least one user manager must remain enabled.' });
    }
    let team = String(body.team || existing.team || '').trim().slice(0, 120);
    const reportsToEmail = lc(existing.reportsToEmail || profile.managerEmail);
    if (reportsToEmail) {
      const manager = (await fullUsers()).find((user) => lc(user.email) === reportsToEmail);
      team = String(manager?.team || manager?.scope || manager?.site || '').trim();
      if (!team) return res.status(400).json({ error: 'Set a team for this user’s manager before saving permissions.' });
    }
    await savePermissionDoc(email, {
      ...existing, name: profile.name, team, reportsToEmail, permissions: flags,
      allowedSites: req.user.role === 'admin' ? allowedSites : [req.user.site],
      allowedLOBs: normalizeList(body.allowedLOBs),
      updatedAt: new Date().toISOString(), updatedBy: req.user.email,
    });
    clearCache('users:');
    res.json({ ok: true });
  }));

  app.put('/api/users/:email/manager', originGuard, authRequired(), userManagerOnly, asyncRoute(async (req, res) => {
    const email = normEmail(req.params.email);
    const managerEmail = normEmail(req.body?.managerEmail);
    if (managerEmail && !isEmail(managerEmail)) return res.status(400).json({ error: 'Select a valid manager.' });
    if (email === managerEmail) return res.status(400).json({ error: 'A user cannot report to themselves.' });
    const row = await getUserRow(email);
    if (!row) return res.status(404).json({ error: 'User not found.' });
    const users = await fullUsers();
    const byEmail = Object.fromEntries(users.map((user) => [lc(user.email), user]));
    requireUserMutationScope(req.user, byEmail[email]);
    let team = byEmail[email]?.team || '';
    if (managerEmail) {
      const manager = byEmail[managerEmail];
      if (!manager || lc(manager.status) !== 'active') return res.status(404).json({ error: 'Manager not found.' });
      if (req.user.role !== 'admin' && lc(manager.site) !== lc(req.user.site)) {
        return res.status(403).json({ error: 'You can only assign a manager from your own site.' });
      }
      team = String(manager.team || manager.scope || manager.site || '').trim();
      if (!team) return res.status(400).json({ error: 'Set a team for this manager before assigning direct reports.' });
      if (hierarchyWouldCycle(byEmail, email, managerEmail)) return res.status(400).json({ error: 'This assignment would create a reporting cycle.' });
    }
    const docs = await permissionDocs();
    const existing = docs.get(email)?.data || { permissions: byEmail[email]?.permissions, allowedSites: [], allowedLOBs: [] };
    await savePermissionDoc(email, { ...existing, name: byEmail[email]?.name, team, reportsToEmail: managerEmail, updatedAt: new Date().toISOString() });
    const data = { ...(row.data || {}), managerEmail, reportsToEmail: managerEmail, team };
    await patchRows('users', { id: `eq.${row.id}` }, { manager_email: managerEmail || null, data, updated_at: new Date().toISOString() });
    clearCache('users:');
    res.json({ ok: true, reportsToEmail: managerEmail, team });
  }));

  /* ── CSV import (create/update users, or sync assessor titles) ── */
  app.post('/api/users/import', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const records = Array.isArray(req.body?.records) ? req.body.records : [];
    if (!records.length) return res.status(400).json({ error: 'Choose a CSV with user rows to import.' });
    if (records.length > 500) return res.status(400).json({ error: 'Import is limited to 500 users per batch.' });
    const schema = await structure();
    const existingUsers = new Map((await fullUsers()).map((user) => [lc(user.email), user]));
    const activeEmails = new Set([...existingUsers.values()].filter((user) => lc(user.status) === 'active').map((user) => lc(user.email)));
    const usersByName = new Map();
    const addName = (name, email) => { const key = String(name || '').trim().toLowerCase().replace(/\s+/g, ' '); if (!key) return; usersByName.set(key, [...new Set([...(usersByName.get(key) || []), email])]); };
    existingUsers.forEach((user, email) => addName(user.name, email));
    const importEmails = new Set(records.map((record) => lc(record?.email)).filter(isEmail));
    records.forEach((record) => addName(record?.name, lc(record?.email)));
    const seen = new Set();
    let created = 0; let updated = 0; const errors = [];
    for (const [index, record] of records.entries()) {
      const row = Number(record?.sourceRow) || index + 2;
      const email = lc(record?.email);
      const role = String(record?.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
      const site = String(record?.site || '').trim();
      const fail = (error) => errors.push({ row, error });
      if (!isEmail(email)) { fail('Invalid email.'); continue; }
      if (seen.has(email)) { fail('Email appears more than once in this CSV.'); continue; }
      seen.add(email);
      if (!ROLE_LIST.includes(role)) { fail(`Invalid role "${String(record?.role || '').trim()}".`); continue; }
      if (SITE_SCOPED_ROLES.includes(role) && (!site || site.toLowerCase() === 'all')) { fail('A specific site is required for this role.'); continue; }
      if (site && site.toLowerCase() !== 'all' && !schema.sites.includes(site)) { fail(`Unknown site "${site}".`); continue; }
      const manager = parseManagerReference(record, usersByName, activeEmails, importEmails);
      if (manager.error) { fail(manager.error); continue; }
      if (!manager.skip && manager.email === email) { fail('A user cannot report to themselves.'); continue; }
      try {
        const current = existingUsers.get(email);
        const saved = await saveUserRecord(req.user, {
          email, role, site: site.toLowerCase() === 'all' ? '' : site,
          name: String(record?.name || '').trim() || email.split('@')[0],
          assessorTitle: pickTitle(record, '') || current?.assessorTitle || '',
          scope: record?.scope === undefined ? undefined : String(record.scope || ''),
          status: String(record?.status || '').trim() || current?.status || 'Active',
          ...(manager.skip ? {} : { managerEmail: manager.email, managerName: manager.name || '' }),
        }, { allowUnknownManager: true });
        if (current) updated += 1; else { created += 1; existingUsers.set(email, saved); }
      } catch (error) { fail(error.message); }
    }
    clearCache('users:');
    res.json({ ok: true, created, updated, errors });
  }));

  app.post('/api/users/sync-titles', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const records = Array.isArray(req.body?.records) ? req.body.records : [];
    if (!records.length) return res.status(400).json({ error: 'Choose a CSV with user emails and assessor titles.' });
    if (records.length > 1000) return res.status(400).json({ error: 'Title sync is limited to 1,000 users per batch.' });
    const seen = new Set();
    let updated = 0; let skippedInactive = 0; let notFound = 0; const errors = [];
    for (const [index, record] of records.entries()) {
      const row = Number(record?.sourceRow) || index + 2;
      const email = lc(record?.email);
      const title = pickTitle(record, '');
      if (!isEmail(email)) { errors.push({ row, error: 'Invalid email.' }); continue; }
      if (seen.has(email)) { errors.push({ row, error: 'Email appears more than once in this CSV.' }); continue; }
      seen.add(email);
      if (!title) { errors.push({ row, error: 'Assessor Title is required.' }); continue; }
      const found = await getUserRow(email);
      if (!found) { notFound += 1; continue; }
      if (lc(found.status || found.data?.status) !== 'active') { skippedInactive += 1; continue; }
      await saveUserData(found, { ...(found.data || {}), assessorTitle: title, title });
      updated += 1;
    }
    clearCache('users:');
    res.json({ ok: true, updated, skippedInactive, notFound, errors });
  }));

  /**
   * Single create/update path (Apps Script saveUser). Normalizes role/scope/title/status/manager, enforces who may
   * write what, keeps users.data._auth untouched (also across an email change) and syncs the permission document.
   */
  async function saveUserRecord(caller, input, { previousEmail = '', allowUnknownManager = false } = {}) {
    const oldEmail = lc(previousEmail) || lc(input.email);
    const row = await getUserRow(oldEmail);
    if (lc(previousEmail) && !row) throw new RuleError('User not found.', 404);
    const profile = cleanProfile(row);
    const [users, docs] = await Promise.all([fullUsers(), permissionDocs()]);
    const byEmail = Object.fromEntries(users.map((user) => [lc(user.email), user]));
    const stored = profile ? { ...profile, team: byEmail[oldEmail]?.team || profile.team, reportsToEmail: byEmail[oldEmail]?.reportsToEmail || profile.reportsToEmail } : null;
    const next = buildUserProfile(input, stored);
    const emailChanged = Boolean(row) && next.email !== lc(row.email);
    if (emailChanged && await getUserRow(next.email)) throw new RuleError('User with this email already exists.', 409);
    const callerProfile = byEmail[lc(caller.email)] || caller;
    authorizeUserWrite({ ...callerProfile, role: caller.role }, stored, next);
    if (next.reportsToEmail) {
      if (!allowUnknownManager && !byEmail[next.reportsToEmail] && !(emailChanged && next.reportsToEmail === oldEmail)) throw new RuleError('Manager not found.', 404);
      if (hierarchyWouldCycle(byEmail, oldEmail, next.reportsToEmail)) throw new RuleError('This assignment would create a reporting cycle.', 400);
    }
    const now = new Date().toISOString();
    const data = { ...(row?.data || {}), ...(profile || {}), ...next, updatedBy: lc(caller.email), createdAt: row?.data?.createdAt || now };
    delete data._auth;
    if (row?.data?._auth) data._auth = row.data._auth;
    const columns = { email: next.email, name: next.name, role: next.role, site: next.site, scope: next.scope, status: next.status, manager_email: next.managerEmail || null, data, updated_at: now };
    if (row && !emailChanged) await patchRows('users', { id: `eq.${row.id}` }, columns);
    else await insertRow('users', { id: encodeURIComponent(next.email), ...columns });
    const oldDoc = docs.get(oldEmail)?.data || {};
    const flags = normalizePermissionFlags(oldDoc.permissions || { canManageUsers: next.role === 'admin' });
    if (next.role === 'admin') flags.canManageUsers = true;
    await savePermissionDoc(next.email, {
      ...oldDoc, name: next.name, team: next.team || oldDoc.team || '', reportsToEmail: next.reportsToEmail, permissions: flags,
      allowedSites: normalizeList(oldDoc.allowedSites), allowedLOBs: normalizeList(oldDoc.allowedLOBs), updatedAt: now, updatedBy: lc(caller.email),
    });
    if (emailChanged) {
      await deleteRows('users', { id: `eq.${row.id}` });
      if (docs.has(oldEmail)) await deleteRows('hub_submissions', { collection: `eq.${PERM_COLLECTION}`, id: `eq.${docs.get(oldEmail).id}` });
      for (const [email, doc] of docs) if (lc(doc.data.reportsToEmail) === oldEmail) await savePermissionDoc(email, { ...doc.data, reportsToEmail: next.email });
      for (const user of users) if (lc(user.reportsToEmail || user.managerEmail) === oldEmail) {
        const child = await getUserRow(user.email);
        if (child) await patchRows('users', { id: `eq.${child.id}` }, { manager_email: next.email, data: { ...(child.data || {}), managerEmail: next.email, reportsToEmail: next.email }, updated_at: now });
      }
    }
    return { ...cleanProfile({ ...columns, id: encodeURIComponent(next.email) }), created: !row };
  }

  app.post('/api/users', originGuard, authRequired(), userManagerOnly, asyncRoute(async (req, res) => {
    try {
      const input = objectBody(req.body);
      const saved = await saveUserRecord(req.user, input, { previousEmail: input.previousEmail });
      clearCache('users:');
      if (!saved.created) return res.status(200).json({ user: saved });
      const issued = await issueInitialPassword(saved.email, req.user.email);
      let emailWarning = '';
      try {
        await sendTemplated('invitation', issued.email, {
          name: issued.name, email: issued.email, initialPassword: issued.password,
        }, { recipientName: issued.name });
      } catch (error) {
        console.warn('[portal] initial-password email was not sent:', error.message);
        emailWarning = 'The user was saved, but the invitation email could not be sent.';
      }
      res.status(201).json({
        user: saved,
        initialPassword: issued.password,
        ...(emailWarning ? { emailWarning } : {}),
      });
    } catch (error) {
      if (error instanceof RuleError) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  }));

  /* ── Invitation / reset / audit ── */
  app.post('/api/users/:email/invite', originGuard, authRequired(), userManagerOnly, asyncRoute(async (req, res) => {
    const row = await getUserRow(req.params.email);
    const profile = cleanProfile(row);
    if (!profile || lc(profile.status) !== 'active') return res.status(404).json({ error: 'An active user account is required before sending an invitation.' });
    requireUserMutationScope(req.user, profile);
    const audit = await passwordAudit(profile.email);
    const issued = audit?.passwordSet
      ? null
      : await issueInitialPassword(profile.email, req.user.email);
    const initialPassword = issued
      ? issued.password
      : 'Use your existing password, or choose Forgot password to reset it.';
    let emailWarning = '';
    try {
      await sendTemplated('invitation', profile.email, {
        name: profile.name,
        email: profile.email,
        initialPassword,
      }, { recipientName: profile.name });
    } catch (error) {
      console.warn('[portal] invitation email was not sent:', error.message);
      emailWarning = 'The invitation email could not be sent.';
    }
    res.json({
      ok: true,
      ...(issued ? { initialPassword: issued.password } : {}),
      ...(emailWarning ? { emailWarning } : {}),
    });
  }));

  app.post('/api/users/:email/reset-link', originGuard, authRequired(), userManagerOnly, asyncRoute(async (req, res) => {
    const row = await getUserRow(req.params.email);
    if (!row) return res.status(404).json({ error: 'User not found.' });
    requireUserMutationScope(req.user, cleanProfile(row));
    await requestPasswordReset(row.email, appOrigin(req));
    res.json({ ok: true });
  }));

  app.post('/api/users/:email/reset-password', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const issued = await issueAdminResetCode(req.params.email, req.user.email);
    await sendTemplated('adminReset', issued.email, { name: issued.name, email: issued.email }, {
      recipientName: issued.name,
      rowsHtml: `<p style="font-size:15px">One-time password: <strong style="font-family:monospace;font-size:17px">${issued.code}</strong><br><span style="color:#806f69;font-size:12px">Valid for 30 minutes and usable once.</span></p>`,
    });
    res.json({ ok: true });
  }));

  app.get('/api/users/:email/password-audit', authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const audit = await passwordAudit(normEmail(req.params.email));
    if (!audit) return res.status(404).json({ error: 'User not found.' });
    res.json({ audit });
  }));

  /* ── Access & Layout, General ── */
  app.get('/api/settings/access', authRequired(), asyncRoute(async (req, res) => {
    const schema = await structure();
    res.json({ config: await loadAccessConfig(schema), defaults: defaultAccessConfig(), forms: (schema.forms || []).map((form) => ({ id: form.id, label: form.label })) });
  }));
  app.put('/api/settings/access', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const schema = await structure();
    let clean;
    try { clean = sanitizeAccessConfig(req.body?.config, (schema.forms || []).map((form) => form.id)); } catch (error) { return res.status(400).json({ error: error.message }); }
    await saveConfigDoc('accessConfig:main', { ...clean, updatedAt: new Date().toISOString(), updatedBy: req.user.email });
    clearCache('portal-access'); clearCache('portal-structure');
    res.json({ config: clean });
  }));

  app.get('/api/settings/portal', authRequired(), asyncRoute(async (req, res) => {
    const settings = await loadPortalSettings();
    res.json({ settings: req.user.role === 'admin' || req.user.role === 'supervisor' ? settings : { permissions: settings.permissions } });
  }));
  app.put('/api/settings/portal', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    let clean;
    try { clean = sanitizePortalSettings(req.body?.settings); } catch (error) { return res.status(400).json({ error: error.message }); }
    await saveConfigDoc('portalSettings:main', { ...clean, updatedAt: new Date().toISOString(), updatedBy: req.user.email });
    res.json({ settings: clean });
  }));

  /* ── Super Admin: schema builder ── */
  app.get('/api/settings/structure', authRequired(), adminOnly, asyncRoute(async (req, res) => {
    res.json({ structure: normalizeStructure(await getPortalStructure()), assessorTitles });
  }));
  app.put('/api/settings/structure', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const current = normalizeStructure(await getPortalStructure());
    let clean;
    try { clean = sanitizeStructure(req.body?.structure, current); } catch (error) { return res.status(400).json({ error: error.message }); }
    await saveConfigDoc('portalStructure:main', clean);
    clearCache('portal-structure'); clearCache('portal-access');
    res.json({ structure: clean });
  }));

  /* ── Emails ── */
  app.get('/api/settings/email-templates', authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const stored = await loadTemplates();
    res.json({ templates: Object.entries(EMAIL_TEMPLATE_DEFS).map(([key, def]) => ({
      key, label: def.label, description: def.description, placeholders: def.placeholders, subjectCcOnly: Boolean(def.subjectCcOnly),
      defaults: resolveEmailTemplate(key, {}), current: resolveEmailTemplate(key, stored),
    })) });
  }));
  app.put('/api/settings/email-templates', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const incoming = objectBody(req.body?.templates);
    const stored = { ...(await loadTemplates()) };
    for (const key of Object.keys(incoming)) if (EMAIL_TEMPLATE_DEFS[key]) stored[key] = sanitizeEmailTemplate(incoming[key], key);
    await saveConfigDoc('emailTemplates:main', { templates: stored, updatedAt: new Date().toISOString(), updatedBy: req.user.email });
    res.json({ ok: true });
  }));
  app.post('/api/settings/email-templates/:key/reset', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    if (!EMAIL_TEMPLATE_DEFS[req.params.key]) return res.status(404).json({ error: 'Unknown email type.' });
    const stored = { ...(await loadTemplates()) };
    delete stored[req.params.key];
    await saveConfigDoc('emailTemplates:main', { templates: stored, updatedAt: new Date().toISOString(), updatedBy: req.user.email });
    res.json({ ok: true });
  }));
  app.get('/api/settings/email-status', authRequired(), adminOnly, asyncRoute(async (req, res) => {
    res.json(await verifyMailer());
  }));
  app.post('/api/settings/email-templates/:key/preview', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
    const key = req.params.key;
    if (!EMAIL_TEMPLATE_DEFS[key]) return res.status(404).json({ error: 'Unknown email type.' });
    const vars = emailSampleVars(key);
    const built = buildTemplatedEmail(key, vars, sanitizeEmailTemplate(req.body?.draft, key), { recipientName: vars.name });
    res.json({ subject: built.subject, html: built.html });
  }));
}
