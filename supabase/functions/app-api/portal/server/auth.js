import { getRuntimeEnv, resetLink } from './runtime.js';
import { Buffer } from 'node:buffer';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cleanProfile, getPermissionDocument, getUserRow, saveUserData, saveUserDataIfAuthMatches } from './db.js';
import { sendPortalEmail } from './mailer.js';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const INITIAL_PASSWORD_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;

function requiredSecret(name) {
  const value = getRuntimeEnv()[name] || '';
  const minimum = name === 'AUTH_PEPPER' ? 16 : 32;
  if (value.length < minimum) throw new Error(`${name} must be configured with at least ${minimum} characters.`);
  return value;
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && timingSafeEqual(a, b);
}

function hmac(key, message) {
  return createHmac('sha256', key).update(message).digest();
}

function hashPassword(password, salt, iterations = 2000) {
  const pepper = requiredSecret('AUTH_PEPPER');
  const message = `${salt}:${pepper}`;
  let digest = hmac(String(password), message);
  for (let round = 1; round < Math.max(1, Math.min(Number(iterations) || 2000, 100000)); round += 1) {
    digest = hmac(digest.toString('base64'), message);
  }
  return { salt, hash: digest.toString('base64'), iterations, algo: `hmac-sha256-x${iterations}` };
}

function verifyPassword(password, stored) {
  if (!stored?.salt || !stored?.hash) return false;
  try {
    return safeEqual(hashPassword(password, stored.salt, stored.iterations).hash, stored.hash);
  } catch (error) {
    if (error.message.includes('AUTH_PEPPER')) throw error;
    return false;
  }
}

function tokenFor(payload) {
  const secret = requiredSecret('SESSION_HMAC_SECRET');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${hmac(secret, body).toString('base64url')}`;
}

function readToken(token, purpose) {
  if (typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = hmac(requiredSecret('SESSION_HMAC_SECRET'), body).toString('base64url');
  if (!safeEqual(signature, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp <= Date.now() || payload.purpose !== purpose) return null;
    return payload;
  } catch {
    return null;
  }
}

function authData(row) {
  return row?.data?._auth && typeof row.data._auth === 'object' ? { ...row.data._auth } : {};
}

function activeIdentity(row) {
  const profile = cleanProfile(row);
  if (!profile || String(profile.status || '').trim().toLowerCase() !== 'active') return null;
  const allowedRoles = new Set(['admin', 'supervisor', 'site_supervisor', 'training_lead', 'sr_trainer', 'trainer']);
  const normalizedRole = String(profile.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!allowedRoles.has(normalizedRole)) return null;
  profile.role = normalizedRole;
  profile.name = String(profile.name || profile.email.split('@')[0]);
  profile.site = String(profile.site || '').trim();
  // 'All' means every site (Apps Script); an empty site is how the policy code expresses that.
  if (profile.site.toLowerCase() === 'all') { profile.site = ''; profile.allSites = true; }
  profile.scope = String(profile.scope || '').trim().toLowerCase();
  return profile;
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: getRuntimeEnv().NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  };
}

export function setSessionCookie(res, token) {
  res.cookie('training_portal_session', token, cookieOptions());
}

export function clearSessionCookie(res) {
  res.clearCookie('training_portal_session', { ...cookieOptions(), maxAge: undefined });
}

export async function login(emailInput, password) {
  const email = String(emailInput || '').trim().toLowerCase();
  if (!email || typeof password !== 'string' || !password) return { ok: false };

  const row = await getUserRow(email);
  const identity = activeIdentity(row);
  if (!identity) return { ok: false };
  const data = { ...(row.data || {}) };
  const credentials = authData(row);
  const now = Date.now();
  let oneTimeCredentialGuards = null;

  if (credentials.lockedUntil && Date.parse(credentials.lockedUntil) > now) return { ok: false, locked: true };
  if (credentials.lockedUntil && Date.parse(credentials.lockedUntil) <= now) {
    credentials.failedAttempts = 0;
    credentials.lockedUntil = null;
  }

  let valid = false;
  if (credentials.resetCode && !credentials.resetCode.used &&
      Date.parse(credentials.resetCode.expiresAt) > now &&
      verifyPassword(password, credentials.resetCode.passwordHash)) {
    credentials.resetCode.used = true;
    credentials.resetCode.usedAt = new Date(now).toISOString();
    credentials.passwordHash = null;
    credentials.mustChangePassword = true;
    credentials.failedAttempts = 0;
    credentials.lockedUntil = null;
    valid = true;
    oneTimeCredentialGuards = {
      'data->_auth->resetCode->passwordHash->>hash': authData(row).resetCode.passwordHash.hash,
      'data->_auth->resetCode->>used': 'false',
    };
  } else if (credentials.passwordHash) {
    const initialExpired = credentials.mustChangePassword &&
      credentials.initialPasswordExpiresAt &&
      Date.parse(credentials.initialPasswordExpiresAt) <= now;
    if (initialExpired) {
      credentials.passwordHash = null;
      credentials.initialPasswordExpiresAt = null;
    } else if (!credentials.mustChangePassword || !credentials.initialPasswordUsed) {
      valid = verifyPassword(password, credentials.passwordHash);
      if (valid && credentials.mustChangePassword) {
        oneTimeCredentialGuards = {
          'data->_auth->passwordHash->>hash': credentials.passwordHash.hash,
          'data->_auth->>initialPasswordUsed': 'false',
        };
      }
    }
  }

  if (!valid) {
    credentials.failedAttempts = (Number(credentials.failedAttempts) || 0) + 1;
    if (credentials.failedAttempts >= 5) {
      credentials.lockedUntil = new Date(now + 15 * 60 * 1000).toISOString();
    }
    data._auth = credentials;
    await saveUserData(row, data);
    return { ok: false, locked: Boolean(credentials.lockedUntil) };
  }

  credentials.failedAttempts = 0;
  credentials.lockedUntil = null;
  credentials.lastLoginAt = new Date(now).toISOString();
  if (credentials.mustChangePassword) {
    credentials.initialPasswordUsed = true;
    credentials.initialPasswordExpiresAt = null;
  }
  data._auth = credentials;
  if (oneTimeCredentialGuards) {
    if (!await saveUserDataIfAuthMatches(row, data, oneTimeCredentialGuards)) return { ok: false };
  } else {
    await saveUserData(row, data);
  }

  const sessionToken = tokenFor({
    purpose: 'session',
    email,
    iat: now,
    exp: now + SESSION_TTL_MS,
    mustChangePassword: Boolean(credentials.mustChangePassword),
    sessionVersion: credentials.sessionVersion || '0',
  });
  return { ok: true, token: sessionToken, mustChangePassword: Boolean(credentials.mustChangePassword) };
}

export async function getSessionUser(token) {
  const payload = readToken(token, 'session');
  if (!payload?.email) return null;
  const row = await getUserRow(payload.email);
  const identity = activeIdentity(row);
  if (!identity) return null;
  const credentials = authData(row);
  if (Number(credentials.lastLogoutIat) >= Number(payload.iat || 0)) return null;
  if ((payload.sessionVersion || '0') !== (credentials.sessionVersion || '0')) return null;
  if (Boolean(payload.mustChangePassword) !== Boolean(credentials.mustChangePassword)) return null;
  return withPermissions(identity, payload.mustChangePassword);
}

/** Identity + permissions of an active user without any session checks (used for admin "View as" previews). */
export async function getUserIdentity(email) {
  const identity = activeIdentity(await getUserRow(email));
  return identity ? withPermissions(identity, false) : null;
}

async function withPermissions(identity, mustChange) {
  const stored = await getPermissionDocument(identity.email);
  const permissions = {
    canViewAllData: false,
    canViewTeamData: false,
    canViewOwnDataOnly: false,
    canExportCSV: false,
    canManageUsers: false,
    canSubmitTOF: true,
    canSendEmail: true,
    ...(stored?.permissions || {}),
  };
  if (!stored && identity.role === 'admin') permissions.canManageUsers = true;
  for (const [flag, value] of Object.entries(permissions)) {
    permissions[flag] = flag === 'canSendEmail' ? value !== false : value === true;
  }
  return {
    ...identity,
    mustChangePassword: Boolean(mustChange),
    team: String(stored?.team || identity.team || identity.scope || identity.site || '').trim(),
    reportsToEmail: String(stored?.reportsToEmail || stored?.managerEmail || identity.managerEmail || '').trim().toLowerCase(),
    permissions,
    allowedSites: Array.isArray(stored?.allowedSites) ? stored.allowedSites : [],
    allowedLOBs: Array.isArray(stored?.allowedLOBs) ? stored.allowedLOBs : [],
  };
}

export async function changePassword(user, oldPassword, newPassword) {
  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  const row = await getUserRow(user.email);
  if (!activeIdentity(row)) throw new Error('Active user not found.');
  const data = { ...(row.data || {}) };
  const credentials = authData(row);
  if (!user.mustChangePassword) {
    if (!oldPassword || !verifyPassword(oldPassword, credentials.passwordHash)) {
      throw new Error('Current password is incorrect.');
    }
  }
  credentials.passwordHash = hashPassword(newPassword, randomBytes(24).toString('hex'));
  credentials.mustChangePassword = false;
  credentials.initialPasswordUsed = true;
  credentials.failedAttempts = 0;
  credentials.lockedUntil = null;
  credentials.lastResetTokenIat = null;
  credentials.resetCode = null;
  credentials.sessionVersion = randomBytes(16).toString('hex');
  data._auth = credentials;
  await saveUserData(row, data);
  const now = Date.now();
  return tokenFor({
    purpose: 'session',
    email: user.email,
    iat: now,
    exp: now + SESSION_TTL_MS,
    mustChangePassword: false,
    sessionVersion: credentials.sessionVersion,
  });
}

export async function logout(user) {
  const row = await getUserRow(user.email);
  if (!row) return;
  const data = { ...(row.data || {}) };
  const credentials = authData(row);
  credentials.lastLogoutIat = Date.now();
  data._auth = credentials;
  await saveUserData(row, data);
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

export async function requestPasswordReset(emailInput, origin) {
  const email = String(emailInput || '').trim().toLowerCase();
  if (!email) return;
  const row = await getUserRow(email);
  const user = activeIdentity(row);
  if (!user) return;

  const now = Date.now();
  const data = { ...(row.data || {}) };
  const credentials = authData(row);
  const iat = now;
  credentials.lastResetTokenIat = iat;
  data._auth = credentials;
  await saveUserData(row, data);

  const token = tokenFor({
    purpose: 'reset',
    email,
    iat,
    exp: now + RESET_TTL_MS,
  });
  const resetUrl = resetLink(token, getRuntimeEnv(), origin);
  await sendPortalEmail({
    to: email,
    subject: 'Reset your Training Portal password',
    text: `Hello ${user.name},\n\nUse this single-use link within 30 minutes to reset your password:\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Hello ${escapeHtml(user.name)},</p><p>Use this single-use link within 30 minutes to reset your password:</p><p><a href="${escapeHtml(resetUrl)}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
}

export async function confirmPasswordReset(token, newPassword) {
  const payload = readToken(token, 'reset');
  if (!payload?.email) throw new Error('This reset link is invalid or has expired.');
  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  const row = await getUserRow(payload.email);
  if (!activeIdentity(row)) throw new Error('This reset link is invalid or has expired.');
  const data = { ...(row.data || {}) };
  const credentials = authData(row);
  if (Number(credentials.lastResetTokenIat) !== Number(payload.iat)) {
    throw new Error('This reset link is invalid or has expired.');
  }
  credentials.passwordHash = hashPassword(newPassword, randomBytes(24).toString('hex'));
  credentials.mustChangePassword = false;
  credentials.initialPasswordUsed = true;
  credentials.failedAttempts = 0;
  credentials.lockedUntil = null;
  credentials.lastResetTokenIat = null;
  credentials.resetCode = null;
  credentials.sessionVersion = randomBytes(16).toString('hex');
  data._auth = credentials;
  const consumed = await saveUserDataIfAuthMatches(row, data, {
    'data->_auth->>lastResetTokenIat': String(payload.iat),
  });
  if (!consumed) throw new Error('This reset link is invalid or has expired.');
}

export function resetTokenIsValid(token) {
  return Boolean(readToken(token, 'reset'));
}

function pushAudit(credentials, type, by) {
  const events = Array.isArray(credentials.audit) ? credentials.audit : [];
  events.push({ type, at: new Date().toISOString(), by: by || '' });
  credentials.audit = events.slice(-25);
}

/**
 * Admin-initiated reset: issues a single-use temporary password (valid 30 minutes) through the
 * same `_auth.resetCode` mechanism that login() already verifies. The caller emails the code.
 */
export async function issueAdminResetCode(targetEmail, actorEmail) {
  const email = String(targetEmail || '').trim().toLowerCase();
  const row = await getUserRow(email);
  const identity = activeIdentity(row);
  if (!identity) throw new Error('An active user account is required.');
  const data = { ...(row.data || {}) };
  const credentials = authData(row);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = randomBytes(12);
  const code = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  credentials.resetCode = {
    passwordHash: hashPassword(code, randomBytes(24).toString('hex')),
    expiresAt: new Date(Date.now() + RESET_TTL_MS).toISOString(),
    used: false,
    issuedBy: actorEmail,
  };
  credentials.failedAttempts = 0;
  credentials.lockedUntil = null;
  credentials.sessionVersion = randomBytes(16).toString('hex');
  pushAudit(credentials, 'admin_reset', actorEmail);
  data._auth = credentials;
  await saveUserData(row, data);
  return { email, name: identity.name, code };
}

/** Issues a random, one-use initial password which expires after 24 hours. */
export async function issueInitialPassword(targetEmail, actorEmail) {
  const email = String(targetEmail || '').trim().toLowerCase();
  const row = await getUserRow(email);
  const identity = activeIdentity(row);
  if (!identity) throw new Error('An active user account is required.');

  const data = { ...(row.data || {}) };
  const credentials = authData(row);
  const password = randomBytes(24).toString('base64url');
  credentials.passwordHash = hashPassword(password, randomBytes(24).toString('hex'));
  credentials.mustChangePassword = true;
  credentials.initialPasswordUsed = false;
  credentials.initialPasswordExpiresAt = new Date(Date.now() + INITIAL_PASSWORD_TTL_MS).toISOString();
  credentials.resetCode = null;
  credentials.failedAttempts = 0;
  credentials.lockedUntil = null;
  credentials.sessionVersion = randomBytes(16).toString('hex');
  pushAudit(credentials, 'initial_password', actorEmail);
  data._auth = credentials;
  await saveUserData(row, data);
  return { email, name: identity.name, password };
}

/** Safe, non-secret view of a user's credential state for the audit panel. */
export async function passwordAudit(targetEmail) {
  const row = await getUserRow(targetEmail);
  if (!row) return null;
  const credentials = authData(row);
  return {
    email: String(row.email || '').toLowerCase(),
    passwordSet: Boolean(credentials.passwordHash),
    mustChangePassword: Boolean(credentials.mustChangePassword),
    initialPasswordUsed: Boolean(credentials.initialPasswordUsed),
    lastLoginAt: credentials.lastLoginAt || '',
    locked: Boolean(credentials.lockedUntil && Date.parse(credentials.lockedUntil) > Date.now()),
    failedAttempts: Number(credentials.failedAttempts) || 0,
    pendingResetCode: Boolean(credentials.resetCode && !credentials.resetCode.used && Date.parse(credentials.resetCode.expiresAt) > Date.now()),
    events: Array.isArray(credentials.audit) ? credentials.audit : [],
  };
}
