// Pure user-normalization and authorization rules, ported from Apps Script
// (normalizeScope_, normalizeRole_, saveUser, userIdentityFromDoc_, fsBuildRow_/fsBuildDocument_).
const lc = (value) => String(value || '').trim().toLowerCase();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['admin', 'supervisor', 'site_supervisor', 'training_lead', 'sr_trainer', 'trainer'];
const SITE_SCOPED = ['training_lead', 'site_supervisor', 'sr_trainer'];

export class RuleError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

/** Apps Script normalizeScope_: BPOs / In-House canonical, anything else is kept trimmed. */
export function normalizeScope(raw) {
  const text = String(raw ?? '').trim();
  const s = text.toLowerCase();
  if (!s) return '';
  if (s.includes('bpo')) return 'BPOs';
  if ((s.includes('in') && s.includes('house')) || s === 'inhouse') return 'In-House';
  return text.slice(0, 80);
}

/** Apps Script role check: lowercase, spaces/hyphens → underscore; '' when not a valid role. */
export function normalizeRole(raw) {
  const role = lc(raw).replace(/[\s-]+/g, '_');
  return ROLES.includes(role) ? role : '';
}

/** Apps Script: only 'password' stays password; everything else is workspace. Web default for new users is password. */
export function normalizeAuthType(raw, fallback = 'password') {
  const value = lc(raw);
  if (!value) return fallback;
  return value === 'password' ? 'password' : 'workspace';
}

/** assessorTitle ?? assessor_title ?? title (Supabase.gs fsBuildRow_ / CSV import), trimmed. */
export function pickTitle(source, fallback = '') {
  if (!source || typeof source !== 'object') return fallback;
  for (const key of ['assessorTitle', 'assessor_title', 'title']) {
    if (source[key] !== undefined && source[key] !== null) return String(source[key]).trim().slice(0, 160);
  }
  return fallback;
}

export function normalizeStatus(raw, fallback = 'Active') {
  const value = lc(raw);
  if (!value) return fallback;
  return value === 'active' ? 'Active' : 'Inactive';
}

/**
 * Build the users.data object for a create/update. `existing` is the stored profile (cleanProfile output, never has _auth).
 * Fields the caller omits keep their stored value (Apps Script behaviour for reportsToEmail / managerName / status).
 */
export function buildUserProfile(input, existing = null) {
  const email = lc(input.email);
  if (!EMAIL.test(email)) throw new RuleError('A valid email is required.');
  const role = normalizeRole(input.role);
  if (!role) throw new RuleError('Select a valid role.');
  const site = String(input.site ?? existing?.site ?? '').trim();
  const siteBlank = !site || site.toLowerCase() === 'all';
  if (SITE_SCOPED.includes(role) && siteBlank) throw new RuleError('A site is required for this role.');
  const scope = input.scope !== undefined ? normalizeScope(input.scope) : normalizeScope(existing?.scope);
  const title = pickTitle(input, pickTitle(existing || {}, ''));
  const managerGiven = input.managerEmail !== undefined || input.reportsToEmail !== undefined;
  const managerEmail = managerGiven ? lc(input.managerEmail ?? input.reportsToEmail) : lc(existing?.reportsToEmail || existing?.managerEmail);
  if (managerEmail && !EMAIL.test(managerEmail)) throw new RuleError('A valid manager email is required.');
  if (managerEmail === email) throw new RuleError('A user cannot report to themselves.');
  const managerName = input.managerName !== undefined ? String(input.managerName).trim().slice(0, 160) : String(existing?.managerName || '').trim();
  return {
    email, role,
    name: String(input.name ?? existing?.name ?? '').trim().slice(0, 160) || email.split('@')[0],
    site: site.toLowerCase() === 'all' ? '' : site,
    scope, title, assessorTitle: title,
    authType: normalizeAuthType(input.authType ?? existing?.authType),
    status: normalizeStatus(input.status, normalizeStatus(existing?.status, 'Active')),
    managerEmail, reportsToEmail: managerEmail, managerName: managerEmail || managerName ? managerName : '',
    team: String(input.team ?? existing?.team ?? '').trim().slice(0, 120) || scope || (site.toLowerCase() === 'all' ? '' : site),
  };
}

/**
 * Authorization for POST /api/users. Admins may do anything. Other user managers may not
 * create/modify admins, touch their own role/site/status, grant a wider scope than their own,
 * or write outside their own site when they are site-scoped.
 */
export function authorizeUserWrite(caller, existing, next) {
  if (caller.role === 'admin') return;
  if (next.role === 'admin' || existing?.role === 'admin') throw new RuleError('Only an admin can create or change an admin account.', 403);
  const self = lc(caller.email) === next.email || (existing && lc(existing.email) === lc(caller.email));
  if (self && existing && (existing.role !== next.role || lc(existing.site) !== lc(next.site) || lc(existing.status) !== lc(next.status))) {
    throw new RuleError('You cannot change your own role, site or status.', 403);
  }
  if (!caller.site) throw new RuleError('Your profile needs a site before you can manage users.', 403);
  if (lc(next.site) !== lc(caller.site) || (existing && lc(existing.site) !== lc(caller.site))) {
    throw new RuleError('You can only manage users in your own site.', 403);
  }
  const currentScope = normalizeScope(existing?.scope);
  if (next.scope && next.scope !== currentScope && next.scope !== normalizeScope(caller.scope)) {
    throw new RuleError('You cannot grant a scope wider than your own.', 403);
  }
}
