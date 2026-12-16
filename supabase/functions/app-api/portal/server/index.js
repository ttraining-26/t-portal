import path from 'node:path';
import { EventEmitter } from 'node:events';
import { Buffer } from 'node:buffer';
import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { logMailerStatus, mailSummary, sendPortalEmail } from './mailer.js';
import { appBaseUrl, corsAllowedOrigin, getRuntimeEnv, isEdge } from './runtime.js';
import {
  changePassword,
  clearSessionCookie,
  confirmPasswordReset,
  getSessionUser,
  getUserIdentity,
  login,
  logout,
  requestPasswordReset,
  setSessionCookie,
} from './auth.js';
import {
  cleanProfile,
  cleanRecord,
  countRows,
  getPortalStructure,
  getUserRow,
  insertRow,
  listRows,
  patchRows,
  saveUserData,
} from './db.js';
import { normalizeStructure } from './structure.js';
import { loadAccessConfig, loadPortalSettings, loadTemplates, registerAdminRoutes } from './admin.js';
import { sendHubConfirmation } from './hub-email.js';
import { decideViewAs, previewUser } from './view-as.js';
import { MAX_UPLOAD_BYTES, driveConfig, normalizeFileLink, safeFileName, uploadToDrive, validateUpload } from './drive.js';
import { visibleHubFields } from './hub-forms.js';
import { applyDemoRequestListFilters } from './hub-list-filters.js';
import {
  canEditSubmission,
  canManageUsers,
  canSubmitObservation,
  normalizeEmail,
  recordInScope,
  requirePermission,
  requireSiteAccess,
  ROLES,
} from './policy.js';

const app = express();
const runtimeEnv = getRuntimeEnv();
const port = Number(runtimeEnv.PORT) || 3001;
const root = path.dirname(fileURLToPath(import.meta.url));
const cache = new Map();
const allowedHubCollections = new Set(['demoRequests', 'materials', 'activities']);
const assessorTitles = [
  'Outsource Training Supervisor',
  'In-house Training Assistant Manager',
  'Site Training Assistant Manager',
  'Site Training Manager',
];

app.disable('x-powered-by');
if (isEdge() || runtimeEnv.TRUST_PROXY) app.set('trust proxy', 1);
// CORS for the static frontend (GitHub Pages) calling this API cross-origin. Auth is a bearer token, so no cookies are needed.
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && corsAllowedOrigin(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-View-As, X-Auth-Mode, X-File-Name, X-File-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    });
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function originGuard(req, res, next) {
  const origin = req.get('origin');
  if (origin && runtimeEnv.APP_ORIGIN && !corsAllowedOrigin(origin)) {
    return res.status(403).json({ error: 'Request origin is not allowed.' });
  }
  next();
}

/** Static frontends send X-Auth-Mode: bearer and keep the session token themselves instead of using a cookie. */
const bearerMode = (req) => req.get('x-auth-mode') === 'bearer';

function authRequired({ allowPasswordChange = false } = {}) {
  return asyncRoute(async (req, res, next) => {
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
    const user = await getSessionUser(bearer ? bearer[1] : req.cookies.training_portal_session);
    if (!user) return res.status(401).json({ error: 'Please sign in again.' });
    if (user.mustChangePassword && !allowPasswordChange) {
      return res.status(403).json({ error: 'Change your password to continue.', code: 'PASSWORD_CHANGE_REQUIRED' });
    }
    req.user = user;
    // Admin "View as": reads are answered as the target user, writes are refused (never run with a spoofed identity).
    const decision = decideViewAs({ user, header: req.get('x-view-as'), method: req.method });
    if (decision.action === 'deny') return res.status(decision.status).json({ error: decision.error, code: decision.code });
    if (decision.action === 'lookup') {
      const target = await getUserIdentity(decision.email);
      if (!target) return res.status(404).json({ error: 'That user is not active.', code: 'VIEW_AS_UNKNOWN' });
      req.realUser = user;
      req.user = previewUser(user, target);
    }
    next();
  });
}

function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access is required.' });
  next();
}

function userManagerOnly(req, res, next) {
  if (!canManageUsers(req.user)) return res.status(403).json({ error: 'User-management permission is required.' });
  next();
}

function objectBody(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function hubForm(schema, requested) {
  const aliases = { demoRequest: 'demoRequests', material: 'materials', activities: 'activities' };
  if (allowedHubCollections.has(requested)) {
    return {
      collection: requested,
      definition: (schema.forms || []).find((form) => aliases[form.id] === requested || form.collection === requested),
    };
  }
  const form = (schema.forms || []).find((item) =>
    item.id === requested || item.collection === requested || `custom_${item.id}` === requested,
  );
  if (!form) return null;
  return {
    collection: aliases[form.id] || form.collection || `custom_${form.id}`,
    definition: form,
  };
}

function validateHubSubmission(input, definition, user) {
  const fields = definition ? visibleHubFields(definition, {}) : [];
  const everyField = definition
    ? (Array.isArray(definition.fields) ? definition.fields
      : Array.isArray(definition.questions) ? definition.questions
        : Object.values(definition.sections || {}).flatMap((items) => Array.isArray(items) ? items : []))
    : [];
  const allowed = new Set(everyField.map((field) => field.id).filter(Boolean));
  const data = {};
  for (const [key, value] of Object.entries(input)) {
    if (key.startsWith('_') || ['id', 'createdBy', 'submittedBy', 'status', 'role', 'permissions', '_auth', 'emailStatus'].includes(key)) continue;
    if (allowed.size && key !== 'site' && !allowed.has(key)) continue;
    if (typeof value === 'string') data[key] = value.trim().slice(0, 5000);
    else if (typeof value === 'boolean' || typeof value === 'number') data[key] = value;
    else if (Array.isArray(value)) data[key] = value.filter((item) => typeof item === 'string').map((item) => item.trim().slice(0, 200)).slice(0, 50);
  }
  const errors = [];
  for (const field of definition ? visibleHubFields(definition, data) : fields) {
    if (field.required === true && !String(data[field.id] ?? '').trim()) errors.push(`${field.label || field.id} is required.`);
    const choices = field.options || field.choices;
    if (field.type === 'url' && data[field.id]) {
      const link = normalizeFileLink(data[field.id]);
      if (!link.ok) errors.push(`${field.label || field.id}: ${link.error}`); else data[field.id] = link.url;
    }
    if (field.type === 'select' && data[field.id] && Array.isArray(choices)) {
      const options = choices.map((choice) => typeof choice === 'object' ? choice.value ?? choice.label : choice);
      if (!options.includes(data[field.id])) errors.push(`${field.label || field.id} is not a valid choice.`);
    }
  }
  if (errors.length) {
    const error = new Error(errors.join(' '));
    error.status = 400;
    throw error;
  }
  if (user.site && user.role !== 'admin') {
    if (data.site && data.site.toLowerCase() !== user.site.toLowerCase()) {
      const error = new Error('You cannot submit for another site.');
      error.status = 403;
      throw error;
    }
    data.site = user.site;
  }
  if (data.site) requireSiteAccess(user, data.site);
  return data;
}

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt < Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function cacheSet(key, value, ttlMs = 30000) {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function clearCache(prefix) {
  for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
}

async function structure() {
  const key = 'portal-structure';
  const cached = cacheGet(key);
  if (cached) return cached;
  const result = normalizeStructure(await getPortalStructure());
  cacheSet(key, result, 60000);
  return result;
}

async function portalAccessConfig() {
  const key = 'portal-access';
  const cached = cacheGet(key);
  if (cached) return cached;
  const rows = await listRows('app_config', { id: 'eq.accessConfig:main' }, { limit: 1 });
  const value = rows[0]?.data && typeof rows[0].data === 'object' ? rows[0].data : {};
  cacheSet(key, value, 30000);
  return value;
}

function formVisibleToUser(form, user, accessConfig) {
  if (user.role === 'admin') return true;
  const roleVisibility = accessConfig.visibility?.[user.role];
  if (roleVisibility && Object.prototype.hasOwnProperty.call(roleVisibility, form.id)) {
    return roleVisibility[form.id] === true;
  }
  return ['supervisor', 'training_lead', 'sr_trainer'].includes(user.role) &&
    ['demoRequest', 'material', 'activities', 'rosterRequest', 'rosterReview'].includes(form.id);
}

async function clientStructure(user) {
  const [schema, accessConfig] = await Promise.all([structure(), portalAccessConfig()]);
  const visibleSites = user.allowedSites?.length
    ? schema.sites.filter((site) => user.allowedSites.some((allowed) => String(site).toLowerCase() === String(allowed).toLowerCase()))
    : ['site_supervisor', 'training_lead', 'sr_trainer'].includes(user.role)
      ? schema.sites.filter((site) => String(site).toLowerCase() === String(user.site).toLowerCase())
      : schema.sites;
  return {
    ...schema,
    sites: visibleSites,
    forms: schema.forms.filter((form) => formVisibleToUser(form, user, accessConfig)),
  };
}

function canAccessForm(user, form, accessConfig) {
  return formVisibleToUser(form, user, accessConfig);
}

function escapeSearch(value) {
  return String(value || '').trim().slice(0, 80).replace(/[,*()\\]/g, ' ');
}

function searchFilter(search, fields) {
  const term = escapeSearch(search);
  if (!term) return null;
  return `(${fields.map((field) => `${field}.ilike.*${term}*`).join(',')})`;
}

async function teamEmails(user) {
  if (user.role !== 'sr_trainer' && !(user.role === 'supervisor' && user.permissions?.canViewTeamData)) return [];
  const [roster, users] = await Promise.all([
    listRows('roster', { manager_email: `eq.${user.email}` }, { limit: 500, select: 'trainer_email,data' }),
    listRows('users', { manager_email: `eq.${user.email}`, status: 'eq.Active' }, { limit: 500, select: 'email,data' }),
  ]);
  return [...new Set([
    ...roster.map((row) => normalizeEmail(row.trainer_email || row.data?.trainerEmail)),
    ...users.map((row) => normalizeEmail(row.email || row.data?.email)),
  ].filter(Boolean))];
}

function roleFilters(user) {
  const filters = {};
  const unrestrictedSupervisor = user.role === 'supervisor' && user.scope === 'in-house';
  if (!unrestrictedSupervisor && user.allowedSites?.length && ['admin', 'supervisor'].includes(user.role)) {
    filters.site = `in.(${user.allowedSites.map((site) => `"${String(site).replace(/["\\]/g, '')}"`).join(',')})`;
  }
  if (!unrestrictedSupervisor && user.allowedLOBs?.length) {
    filters.lob = `in.(${user.allowedLOBs.map((lob) => `"${String(lob).replace(/["\\]/g, '')}"`).join(',')})`;
  }
  if (['site_supervisor', 'training_lead'].includes(user.role)) {
    if (user.site) filters.site = `eq.${user.site}`;
    else if (user.allowedSites?.length) {
      filters.site = `in.(${user.allowedSites.map((site) => `"${String(site).replace(/["\\]/g, '')}"`).join(',')})`;
    } else filters.id = 'eq.__no_authorized_site__';
  }
  if (user.role === 'sr_trainer') {
    filters.or = `(assessor_email.eq.${user.email},data->>assessorEmail.eq.${user.email},data->>email.eq.${user.email},data->>submittedBy.eq.${user.email})`;
  } else if (user.role === 'trainer') {
    filters.or = `(trainer_email.eq.${user.email},assessor_email.eq.${user.email},data->>trainerEmail.eq.${user.email},data->>assessorEmail.eq.${user.email})`;
  } else if (user.role === 'supervisor' && user.scope !== 'in-house') {
    if (user.permissions?.canViewOwnDataOnly) {
      filters.or = `(assessor_email.eq.${user.email},data->>assessorEmail.eq.${user.email},data->>email.eq.${user.email},data->>submittedBy.eq.${user.email})`;
    } else if (!user.permissions?.canViewTeamData) {
      filters.id = 'eq.__no_authorized_records__';
    }
  }
  return filters;
}

function evaluationPath(data) {
  const type = String(data.assessmentType || '');
  const stage = String(data.trainingStage || '');
  if (type === 'Demo' || type === 'Re-demo') return 'demo';
  if (type === 'Coaching') return 'coaching';
  if (type === 'Training Session') return 'trainingSession';
  if (type === 'Side-by-Side (OJT)') return 'sideBySideOjt';
  if (stage === 'Knowledge Delivery') return data.deliveryType === 'Gamification' ? 'gamification' : 'knowledgeDelivery';
  if (stage === 'Shadowing') return 'debriefing';
  if (stage === 'Certification' || stage === 'Summative') return 'summative';
  if (stage === 'Live Task' || stage === 'Nesting') {
    if (data.ltNestingStage === 'Briefing') return 'briefing';
    if (data.ltNestingStage === 'Login Hours') return 'floorSupport';
    if (data.ltNestingStage === 'Debriefing') return 'debriefing';
  }
  return 'demo';
}

// Trainer/Action-plan evaluations of Live Task or Nesting may carry an optional coaching section.
function coachingApplies(data) {
  return ['Trainer Evaluation', 'Action Plan Evaluation'].includes(data.assessmentType) &&
    ['Live Task', 'Nesting'].includes(data.trainingStage);
}

function validateEvaluation(data, schema) {
  const errors = [];
  const required = ['site', 'lob', 'assessorTitle', 'assessmentType', 'trainerEmail'];
  for (const field of required) if (!String(data[field] || '').trim()) errors.push(`${field} is required.`);
  if (data.assessmentType === 'Trainer Evaluation' || data.assessmentType === 'Action Plan Evaluation') {
    if (!data.trainingStage) errors.push('Training stage is required.');
    if (data.trainingStage === 'Live Task' && !data.liveTaskDay) errors.push('Live task day is required.');
    if (data.trainingStage === 'Nesting' && !data.nestingWeek) errors.push('Nesting week is required.');
    if (['Live Task', 'Nesting'].includes(data.trainingStage) && !data.ltNestingStage) {
      errors.push('LT/Nesting stage is required.');
    }
    if (data.trainingStage === 'Knowledge Delivery' && !data.deliveryType) errors.push('Delivery type is required.');
  }

  const path = evaluationPath(data);
  if (Array.isArray(schema.sites) && schema.sites.length && !schema.sites.includes(data.site)) errors.push('Select a valid site.');
  if (Array.isArray(schema.lobs) && schema.lobs.length && !schema.lobs.includes(data.lob)) errors.push('Select a valid LOB.');
  if (!['Demo', 'Re-demo', 'Trainer Evaluation', 'Action Plan Evaluation', 'Coaching', 'Training Session', 'Side-by-Side (OJT)'].includes(data.assessmentType)) {
    errors.push('Select a valid assessment type.');
  }
  let questions = Array.isArray(schema?.sections?.[path]) ? schema.sections[path] : [];
  if (path === 'floorSupport') {
    if (!['Yes', 'No'].includes(data.conductedSbs)) errors.push('Select Yes or No for the Side-by-Side question.');
    questions = questions.filter((question) => !['floorSbs', 'floorSbsDocs'].includes(question.id));
  }
  const checkQuestions = (items) => {
    for (const question of items) {
      if (!question?.id) continue;
      const value = data[question.id];
      if (question.type === 'rating') {
        if ((value === '' || value === null || value === undefined) && question.required !== false) {
          errors.push(`${question.label} rating is required.`);
        } else if (value !== '' && value !== null && value !== undefined &&
          (!Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 5)) {
          errors.push(`${question.label} rating must be from 1 to 5.`);
        }
      } else if (question.required === true &&
        (value === undefined || value === null || String(value).trim() === '')) {
        errors.push(`${question.label} is required.`);
      }
      if (question.type === 'yesno' && value !== undefined && value !== '' && !['Yes', 'No'].includes(value)) {
        errors.push(`${question.label} must be Yes or No.`);
      }
      const options = question.options || question.choices;
      if (question.type === 'select' && value && Array.isArray(options)) {
        const valid = options.map((option) => typeof option === 'object' ? option.value ?? option.label : option);
        if (!valid.includes(value)) errors.push(`${question.label} is not a valid choice.`);
      }
      if (question.type === 'multiselect' && Array.isArray(value) && Array.isArray(options)) {
        const valid = options.map((option) => typeof option === 'object' ? option.value ?? option.label : option);
        if (value.some((item) => !valid.includes(item))) errors.push(`${question.label} contains an invalid choice.`);
      }
    }
  };
  checkQuestions(questions);
  if (data.coachingObserved !== undefined && !['Yes', 'No'].includes(data.coachingObserved)) {
    errors.push('Coaching observed must be Yes or No.');
  }
  if (coachingApplies(data) && data.coachingObserved === 'Yes') {
    checkQuestions(Array.isArray(schema?.sections?.coaching) ? schema.sections.coaching : []);
  }
  if (path === 'floorSupport' && data.conductedSbs === 'Yes') {
    checkQuestions(Array.isArray(schema?.sections?.sideBySideOjt) ? schema.sections.sideBySideOjt : []);
  }
  return { errors, path };
}

function safeSubmissionData(input, user, schema) {
  const forbidden = new Set(['id', '_id', '_auth', 'role', 'permissions', 'submittedBy', 'assessorEmail', 'scope']);
  const source = objectBody(input);
  const path = evaluationPath(source);
  const questions = Array.isArray(schema.sections?.[path]) ? schema.sections[path] : [];
  const sbsQuestions = path === 'floorSupport' && source.conductedSbs === 'Yes'
    ? (schema.sections?.sideBySideOjt || [])
    : [];
  const coachingQuestions = coachingApplies(source) && source.coachingObserved === 'Yes'
    ? (schema.sections?.coaching || [])
    : [];
  const allowedFields = new Set([
    'site', 'lob', 'assessorTitle', 'assessmentType', 'trainingStage', 'deliveryType',
    'liveTaskDay', 'nestingWeek', 'ltNestingStage', 'trainerEmail', 'trainerName',
    'agentEmail', 'trainingPlan', 'batchNumber', 'managerEmail', 'coachingObserved',
    ...coachingQuestions.map((question) => question.id), ...questions.map((question) => question.id),
    ...sbsQuestions.map((question) => question.id),
  ]);
  const data = {};
  for (const [key, value] of Object.entries(source)) {
    if (forbidden.has(key) || key.startsWith('_') || !allowedFields.has(key)) continue;
    if (typeof value === 'string') data[key] = value.trim().slice(0, 5000);
    else if (typeof value === 'number' || typeof value === 'boolean' || value === null) data[key] = value;
    else if (Array.isArray(value)) data[key] = value.slice(0, 100).map((item) => String(item).slice(0, 500));
  }
  data.email = user.email;
  data.assessorEmail = user.email;
  data.assessorTitle = String(user.assessorTitle || user.title || '').trim();
  if (user.site && !['admin', 'supervisor'].includes(user.role)) data.site = user.site;
  data.trainerEmail = normalizeEmail(data.trainerEmail);
  data.timestamp = new Date().toISOString();
  data.submittedBy = user.email;

  const { errors } = validateEvaluation(data, schema);
  if (!data.assessorTitle) errors.push('Your profile must have an Assessor Title before you can submit.');
  if (data.trainerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.trainerEmail)) {
    errors.push('A valid trainer email is required.');
  }
  if (path === 'floorSupport' && data.conductedSbs !== 'Yes') {
    for (const question of schema.sections?.sideBySideOjt || []) delete data[question.id];
    delete data.floorSbs;
    delete data.floorSbsDocs;
  }
  if (errors.length) {
    const error = new Error(errors.join(' '));
    error.status = 400;
    throw error;
  }
  const ratings = [];
  for (const question of [...questions, ...sbsQuestions]) {
    const value = data[question.id];
    if (question.type === 'rating' && value !== '' && value !== undefined && value !== null) {
      ratings.push(Number(value));
    }
  }
  data.scorePct = ratings.length ? Math.round((ratings.reduce((sum, value) => sum + value, 0) / (ratings.length * 5)) * 100) : null;
  data.scoreAvg = ratings.length ? Number((ratings.reduce((sum, value) => sum + value, 0) / ratings.length).toFixed(2)) : null;
  const coachingRatings = coachingQuestions
    .filter((question) => question.type === 'rating' && data[question.id] !== undefined && data[question.id] !== '')
    .map((question) => Number(data[question.id]));
  if (coachingRatings.length) {
    data.coachingScorePct = Math.round((coachingRatings.reduce((sum, value) => sum + value, 0) / (coachingRatings.length * 5)) * 100);
  }
  data.scope = String(user.scope || '');
  return data;
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, emailConfigured: mailSummary().configured });
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

app.post('/api/auth/login', originGuard, authLimiter, asyncRoute(async (req, res) => {
  const result = await login(req.body?.email, req.body?.password);
  if (!result.ok) {
    return res.status(result.locked ? 429 : 401).json({
      error: result.locked ? 'Too many attempts. Try again in 15 minutes.' : 'Invalid email or password.',
    });
  }
  if (bearerMode(req)) return res.json({ ok: true, mustChangePassword: result.mustChangePassword, token: result.token });
  setSessionCookie(res, result.token);
  res.json({ ok: true, mustChangePassword: result.mustChangePassword });
}));

app.post('/api/auth/forgot', originGuard, authLimiter, asyncRoute(async (req, res) => {
  try {
    await requestPasswordReset(req.body?.email, appBaseUrl());
  } catch (error) {
    console.error('Password reset request failed:', error.message);
  }
  res.json({ ok: true, message: 'If an active account exists, password reset instructions will be sent.' });
}));

app.post('/api/auth/reset', originGuard, authLimiter, asyncRoute(async (req, res) => {
  await confirmPasswordReset(req.body?.token, req.body?.password);
  res.json({ ok: true });
}));

app.get('/api/me', authRequired({ allowPasswordChange: true }), (req, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/change-password', originGuard, authRequired({ allowPasswordChange: true }), asyncRoute(async (req, res) => {
  const token = await changePassword(req.user, req.body?.currentPassword, req.body?.password);
  if (bearerMode(req)) return res.json({ ok: true, token });
  setSessionCookie(res, token);
  res.json({ ok: true });
}));

app.post('/api/auth/logout', originGuard, authRequired({ allowPasswordChange: true }), asyncRoute(async (req, res) => {
  await logout(req.user);
  clearSessionCookie(res);
  res.json({ ok: true });
}));

app.get('/api/bootstrap', authRequired(), asyncRoute(async (req, res) => {
  const schema = await clientStructure(req.user);
  const [access, portal] = await Promise.all([loadAccessConfig(schema), loadPortalSettings()]);
  res.json({
    user: req.user,
    structure: schema,
    defaults: { sites: schema.sites, lobs: schema.lobs, assessorTitles },
    access: {
      visibility: access.visibility[req.user.role] || {},
      dataScope: access.dataScopes[req.user.role] || 'own',
      hubOrder: access.hubOrder,
      reportTabOrder: access.reportTabOrder,
      hiddenModules: schema.hiddenModules || [],
    },
    portalPermissions: portal.permissions,
  });
}));

const EXPORT_ROW_CAP = 5000;
const EXPORT_CAP_MESSAGE = 'Export is capped at 5,000 rows — narrow your filters and try again.';
app.get('/api/submissions', authRequired(), asyncRoute(async (req, res) => {
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
  const page = Math.max(1, Number(req.query.page) || 1);
  const offset = (page - 1) * pageSize;
  if (String(req.query.export || '') === '1') {
    // CSV export reads the same scoped list, but only for admins or users granted canExportCSV, capped like Apps Script.
    if (req.user.role !== 'admin' && req.user.permissions?.canExportCSV !== true) return res.status(403).json({ error: 'You are not allowed to export submissions.' });
    if (offset >= EXPORT_ROW_CAP) return res.status(400).json({ error: EXPORT_CAP_MESSAGE });
  }
  const filters = roleFilters(req.user);
  const andClauses = [];
  if (filters.or) {
    andClauses.push(`or${filters.or}`);
    delete filters.or;
  }
  const { site, lob, type, status, from, to } = req.query;
  if ((from && !/^\d{4}-\d{2}-\d{2}$/.test(String(from))) ||
      (to && !/^\d{4}-\d{2}-\d{2}$/.test(String(to)))) {
    return res.status(400).json({ error: 'Date filters must use YYYY-MM-DD format.' });
  }
  if (site) {
    requireSiteAccess(req.user, site);
    filters.site = `eq.${String(site).slice(0, 120)}`;
  }
  if (lob) {
    const allowed = req.user.allowedLOBs || [];
    if (allowed.length && !allowed.some((item) => String(item).toLowerCase() === String(lob).toLowerCase())) {
      return res.status(403).json({ error: 'You are not authorized to access this LOB.' });
    }
    filters.lob = `eq.${String(lob).slice(0, 120)}`;
  }
  if (type) filters.assessment_type = `eq.${String(type).slice(0, 120)}`;
  if (status) filters.status = `eq.${String(status).slice(0, 80)}`;
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(String(from))) andClauses.push(`timestamp.gte.${from}T00:00:00.000Z`);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(String(to))) andClauses.push(`timestamp.lte.${to}T23:59:59.999Z`);
  const search = searchFilter(req.query.search, [
    'trainer_name', 'trainer_email', 'assessor_email', 'site', 'lob',
    'data->>trainerName', 'data->>trainerEmail', 'data->>agentEmail', 'data->>assessor',
  ]);
  if (search) andClauses.push(`or${search}`);

  let team = [];
  if (req.user.role === 'sr_trainer') {
    // sr_trainers may review their own assessments, not the trainer records they manage.
  } else if (req.user.role === 'supervisor' && req.user.permissions?.canViewTeamData && req.user.scope !== 'in-house') {
    team = await teamEmails(req.user);
    filters.assessor_email = `in.(${team.length ? team.map((email) => `"${email}"`).join(',') : '"__no_team__"'})`;
  }
  if (andClauses.length) filters.and = `(${andClauses.join(',')})`;
  const cacheKey = `subs:${req.user.email}:${JSON.stringify({ filters, offset, pageSize })}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);
  const [rows, total] = await Promise.all([
    listRows('submissions', filters, { limit: pageSize, offset, order: 'timestamp.desc' }),
    countRows('submissions', filters),
  ]);
  const data = rows.map(cleanRecord).filter((record) => recordInScope(record, req.user, team));
  const result = { rows: data, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  cacheSet(cacheKey, result, 10000);
  res.json(result);
}));

app.post('/api/submissions', originGuard, authRequired(), asyncRoute(async (req, res) => {
  requirePermission(req.user, 'canSubmitTOF');
  if (!canSubmitObservation(req.user)) {
    return res.status(403).json({ error: 'Your role cannot submit observations.' });
  }
  const schema = await structure();
  const data = safeSubmissionData(req.body?.data, req.user, schema);
  requireSiteAccess(req.user, data.site);
  const id = randomUUID();
  const row = await insertRow('submissions', {
    id,
    data,
    timestamp: data.timestamp,
    assessor_email: data.assessorEmail,
    trainer_email: data.trainerEmail,
    trainer_name: data.trainerName || '',
    site: data.site,
    lob: data.lob,
    scope: data.scope,
    assessment_type: data.assessmentType,
    training_stage: data.trainingStage || '',
    score: data.scorePct,
  });
  clearCache('subs:');
  res.status(201).json({ row: cleanRecord(row) });
}));

app.patch('/api/submissions/:id', originGuard, authRequired(), asyncRoute(async (req, res) => {
  if (!canEditSubmission(req.user)) return res.status(403).json({ error: 'You cannot edit submissions.' });
  const schema = await structure();
  const incoming = objectBody(req.body?.data);
  const { errors } = validateEvaluation(incoming, schema);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });
  const existing = await listRows('submissions', { id: `eq.${req.params.id}` }, { limit: 1 });
  if (!existing[0]) return res.status(404).json({ error: 'Submission not found.' });
  const current = cleanRecord(existing[0]);
  if (req.user.role !== 'admin' && current.scope !== 'in-house') {
    return res.status(403).json({ error: 'You cannot edit this submission.' });
  }
  const nextData = { ...(existing[0].data || {}), ...incoming, updatedAt: new Date().toISOString() };
  delete nextData._auth;
  const rows = await patchRows('submissions', { id: `eq.${req.params.id}` }, { data: nextData });
  clearCache('subs:');
  res.json({ row: cleanRecord(rows[0]) });
}));

app.post('/api/submissions/:id/feedback', originGuard, authRequired(), asyncRoute(async (req, res) => {
  const portalSettings = await loadPortalSettings();
  if (!(portalSettings.permissions.sendFeedbackEmail || ['admin', 'supervisor']).includes(req.user.role) || req.user.permissions?.canSendEmail === false) {
    return res.status(403).json({ error: 'You are not authorized to send evaluation feedback.' });
  }
  const rows = await listRows('submissions', { id: `eq.${req.params.id}` }, { limit: 1 });
  const source = rows[0];
  if (!source) return res.status(404).json({ error: 'Submission not found.' });
  const row = cleanRecord(source);
  const team = await teamEmails(req.user);
  if (!recordInScope(row, req.user, team)) return res.status(403).json({ error: 'You cannot access this submission.' });
  const recipient = normalizeEmail(row.trainerEmail || row.trainer_email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return res.status(400).json({ error: 'This submission has no valid trainer email.' });
  }
  const message = String(req.body?.message || '').trim().slice(0, 5000);
  if (!message) return res.status(400).json({ error: 'Enter feedback before sending.' });
  const safe = (value) => String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const trainerName = row.trainerName || recipient;
  await sendPortalEmail({
    to: recipient,
    subject: `Training feedback - ${String(row.site || 'Training Portal').slice(0, 120)}`,
    text: `Hello ${trainerName},\n\n${message}\n\nAssessment: ${row.assessmentType || 'Evaluation'}\nSite: ${row.site || '—'}\nDate: ${row.timestamp || row.createdAt || '—'}`,
    html: `<p>Hello ${safe(trainerName)},</p><p>${safe(message).replace(/\n/g, '<br>')}</p><hr><p><strong>Assessment:</strong> ${safe(row.assessmentType || 'Evaluation')}<br><strong>Site:</strong> ${safe(row.site || '—')}<br><strong>Date:</strong> ${safe(row.timestamp || row.createdAt || '—')}</p>`,
  });
  res.json({ ok: true });
}));

app.get('/api/roster', authRequired(), asyncRoute(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 50));
  const filters = {};
  if (['site_supervisor', 'training_lead'].includes(req.user.role)) {
    if (req.user.site) filters.site = `eq.${req.user.site}`;
    else if (req.user.allowedSites?.length) {
      filters.site = `in.(${req.user.allowedSites.map((site) => `"${String(site).replace(/["\\]/g, '')}"`).join(',')})`;
    } else filters.id = 'eq.__no_authorized_site__';
  }
  if (req.user.allowedSites?.length && ['admin', 'supervisor'].includes(req.user.role) &&
      !(req.user.role === 'supervisor' && req.user.scope === 'in-house')) {
    filters.site = `in.(${req.user.allowedSites.map((site) => `"${String(site).replace(/["\\]/g, '')}"`).join(',')})`;
  }
  if (req.user.allowedLOBs?.length) {
    filters.lob = `in.(${req.user.allowedLOBs.map((lob) => `"${String(lob).replace(/["\\]/g, '')}"`).join(',')})`;
  }
  if (req.user.role === 'sr_trainer') filters.manager_email = `eq.${req.user.email}`;
  if (req.user.role === 'trainer') filters.trainer_email = `eq.${req.user.email}`;
  if (req.query.site) {
    requireSiteAccess(req.user, req.query.site);
    filters.site = `eq.${String(req.query.site).slice(0, 120)}`;
  }
  const search = escapeSearch(req.query.search);
  if (search) filters.or = `(trainer_name.ilike.*${search}*,trainer_email.ilike.*${search}*,data->>trainerName.ilike.*${search}*,data->>trainerEmail.ilike.*${search}*)`;
  const cacheKey = `roster:${req.user.email}:${JSON.stringify({ filters, page, pageSize })}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);
  const [rows, total] = await Promise.all([
    listRows('roster', filters, { limit: pageSize, offset: (page - 1) * pageSize, order: 'trainer_name.asc' }),
    countRows('roster', filters),
  ]);
  const result = { rows: rows.map(cleanRecord), page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  cacheSet(cacheKey, result, 10000);
  res.json(result);
}));

app.get('/api/roster-requests', authRequired(), asyncRoute(async (req, res) => {
  if (!['admin', 'supervisor', 'training_lead', 'sr_trainer'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Your role cannot view roster requests.' });
  }
  const filters = {};
  if (!['admin', 'supervisor'].includes(req.user.role)) filters.requested_by = `eq.${req.user.email}`;
  if (req.user.allowedSites?.length) {
    filters.site = `in.(${req.user.allowedSites.map((site) => `"${String(site).replace(/["\\]/g, '')}"`).join(',')})`;
  }
  const cacheKey = `roster-requests:${req.user.email}:${JSON.stringify(filters)}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);
  const rows = await listRows('roster_requests', filters, {
    limit: 100,
    offset: 0,
    order: 'created_at.desc',
  });
  const scoped = rows.map(cleanRecord).filter((row) =>
    ['admin', 'supervisor'].includes(req.user.role) ||
    !req.user.site || String(row.site || '').toLowerCase() === req.user.site.toLowerCase(),
  );
  const result = { rows: scoped };
  cacheSet(cacheKey, result, 10000);
  res.json(result);
}));

app.post('/api/roster-requests', originGuard, authRequired(), asyncRoute(async (req, res) => {
  if (!['admin', 'supervisor', 'training_lead', 'sr_trainer'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Your role cannot submit roster requests.' });
  }
  const payload = objectBody(req.body);
  const action = String(payload.action || '').toLowerCase();
  if (!['add', 'change', 'terminate', 'reassign'].includes(action)) {
    return res.status(400).json({ error: 'Choose a valid roster action.' });
  }
  const trainerEmail = normalizeEmail(payload.trainerEmail);
  const site = (req.user.role !== 'admin' && req.user.site) || String(payload.site || req.user.site || '').trim();
  if (site) requireSiteAccess(req.user, site);
  if (action === 'add' && (!payload.trainerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trainerEmail))) {
    return res.status(400).json({ error: 'A trainer name and valid email are required.' });
  }
  if (action === 'add' && !site) return res.status(400).json({ error: 'A site is required for a new trainer.' });
  if (action !== 'add' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trainerEmail)) {
    return res.status(400).json({ error: 'A valid trainer email is required.' });
  }
  if (action === 'terminate' && !String(payload.reason || '').trim()) {
    return res.status(400).json({ error: 'A reason is required to terminate a trainer.' });
  }
  if (action === 'change' && !['trainerName', 'site', 'lob', 'managerEmail', 'newManagerEmail'].some((key) => String(payload[key] || '').trim())) {
    return res.status(400).json({ error: 'Provide at least one trainer detail to change.' });
  }
  if (action === 'reassign' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(payload.newManagerEmail))) {
    return res.status(400).json({ error: 'A valid new manager email is required.' });
  }
  const data = {
    action,
    trainerEmail,
    trainerName: String(payload.trainerName || '').trim().slice(0, 160),
    site,
    lob: String(payload.lob || '').trim().slice(0, 120),
    newManagerEmail: normalizeEmail(payload.newManagerEmail),
    managerEmail: normalizeEmail(payload.managerEmail),
    reason: String(payload.reason || '').trim().slice(0, 2000),
    status: 'Pending',
    requestedBy: req.user.email,
    createdAt: new Date().toISOString(),
  };
  const row = await insertRow('roster_requests', {
    id: randomUUID(),
    data,
    action,
    status: 'Pending',
    requested_by: req.user.email,
    created_at: data.createdAt,
  });
  clearCache('roster-requests:');
  res.status(201).json({ row: cleanRecord(row) });
}));

app.post('/api/roster-requests/:id/decision', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
  const decision = String(req.body?.decision || '');
  if (!['Approved', 'Rejected'].includes(decision)) return res.status(400).json({ error: 'Choose Approved or Rejected.' });
  const requestRows = await listRows('roster_requests', { id: `eq.${req.params.id}` }, { limit: 1 });
  const source = requestRows[0];
  if (!source) return res.status(404).json({ error: 'Roster request not found.' });
  const requestData = { ...(source.data || {}) };
  if (decision === 'Approved') {
    const email = normalizeEmail(requestData.trainerEmail);
    const rosterRows = await listRows('roster', { trainer_email: `eq.${email}` }, { limit: 1 });
    if (requestData.action === 'terminate') {
      if (rosterRows[0]) await patchRows('roster', { id: `eq.${rosterRows[0].id}` }, {
        status: 'Inactive',
        data: { ...(rosterRows[0].data || {}), status: 'Inactive' },
      });
    } else {
      const currentData = rosterRows[0]?.data || {};
      const newManagerEmail = normalizeEmail(requestData.newManagerEmail || requestData.managerEmail || currentData.managerEmail);
      if (newManagerEmail) {
        const manager = cleanProfile(await getUserRow(newManagerEmail));
        if (!manager || manager.status.toLowerCase() !== 'active' ||
            !['training_lead', 'sr_trainer', 'site_supervisor', 'supervisor', 'admin'].includes(manager.role)) {
          return res.status(400).json({ error: 'Select an active user who can manage a roster.' });
        }
        if (manager.site && requestData.site && manager.site.toLowerCase() !== String(requestData.site).toLowerCase()) {
          return res.status(400).json({ error: 'The new manager must belong to the requested site.' });
        }
      }
      const update = {
        ...currentData,
        trainerEmail: email,
        trainerName: requestData.trainerName || currentData.trainerName || '',
        site: requestData.site || currentData.site || '',
        lob: requestData.lob || currentData.lob || '',
        managerEmail: newManagerEmail,
        status: 'Active',
        updatedAt: new Date().toISOString(),
      };
      if (rosterRows[0]) {
        await patchRows('roster', { id: `eq.${rosterRows[0].id}` }, {
          data: update,
          site: update.site,
          lob: update.lob,
          manager_email: update.managerEmail,
          status: update.status,
          updated_at: update.updatedAt,
        });
      } else {
        await insertRow('roster', {
          id: encodeURIComponent(email),
          data: update,
          trainer_email: email,
          trainer_name: update.trainerName,
          site: update.site,
          lob: update.lob,
          manager_email: update.managerEmail || null,
          status: 'Active',
        });
      }
    }
  }
  requestData.status = decision;
  requestData.decisionComment = String(req.body?.comment || '').slice(0, 2000);
  requestData.decidedBy = req.user.email;
  requestData.decidedAt = new Date().toISOString();
  const updated = await patchRows('roster_requests', { id: `eq.${req.params.id}` }, {
    data: requestData,
    status: decision,
  });
  clearCache('roster');
  clearCache('roster-requests:');
  res.json({ row: cleanRecord(updated[0]) });
}));

app.get('/api/hub/:collection', authRequired(), asyncRoute(async (req, res) => {
  const [schema, accessConfig] = await Promise.all([structure(), portalAccessConfig()]);
  const form = hubForm(schema, req.params.collection);
  if (!form) return res.status(404).json({ error: 'Unknown form collection.' });
  if (form.definition && !canAccessForm(req.user, form.definition, accessConfig)) {
    return res.status(403).json({ error: 'This form is not available to your role.' });
  }
  const collection = form.collection;
  const filters = { collection: `eq.${collection}` };
  if (req.user.allowedSites?.length && ['admin', 'supervisor'].includes(req.user.role)) {
    filters.site = `in.(${req.user.allowedSites.map((site) => `"${String(site).replace(/["\\]/g, '')}"`).join(',')})`;
  }
  if (req.user.allowedLOBs?.length) {
    filters.lob = `in.(${req.user.allowedLOBs.map((lob) => `"${String(lob).replace(/["\\]/g, '')}"`).join(',')})`;
  }
  if (['site_supervisor', 'training_lead'].includes(req.user.role)) {
    if (req.user.site) filters.site = `eq.${req.user.site}`;
    else if (req.user.allowedSites?.length) {
      filters.site = `in.(${req.user.allowedSites.map((site) => `"${String(site).replace(/["\\]/g, '')}"`).join(',')})`;
    } else filters.id = 'eq.__no_authorized_site__';
  }
  if (req.user.role === 'trainer') filters.created_by = `eq.${req.user.email}`;
  if (req.user.role === 'sr_trainer') filters.created_by = `eq.${req.user.email}`;
  if (collection === 'demoRequests') {
    const applied = applyDemoRequestListFilters(filters, req.query, req.user, form.definition, schema);
    if (applied.error) return res.status(400).json({ error: applied.error });
    Object.assign(filters, applied.filters);
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
  const search = escapeSearch(req.query.search);
  if (search) {
    filters.or = `(created_by.ilike.*${search}*,site.ilike.*${search}*,data->>title.ilike.*${search}*,data->>candidateEmail.ilike.*${search}*,data->>trainerEmail.ilike.*${search}*,data->>agentName.ilike.*${search}*,data->>meetingType.ilike.*${search}*)`;
  }
  const cacheKey = `hub:${req.user.email}:${JSON.stringify({ collection, filters, page, pageSize })}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);
  const [rows, total] = await Promise.all([
    listRows('hub_submissions', filters, {
    limit: pageSize,
    offset: (page - 1) * pageSize,
    order: 'created_at.desc',
    }),
    countRows('hub_submissions', filters),
  ]);
  const team = await teamEmails(req.user);
  const result = {
    rows: rows.map(cleanRecord).filter((row) => recordInScope(row, req.user, team) ||
      row.createdBy === req.user.email || ['admin', 'supervisor', 'training_lead', 'sr_trainer', 'site_supervisor'].includes(req.user.role)),
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  };
  cacheSet(cacheKey, result, 10000);
  res.json(result);
}));

app.post('/api/hub/:collection', originGuard, authRequired(), asyncRoute(async (req, res) => {
  const [schema, accessConfig] = await Promise.all([structure(), portalAccessConfig()]);
  const form = hubForm(schema, req.params.collection);
  if (!form) return res.status(404).json({ error: 'Unknown form collection.' });
  if (form.definition && !canAccessForm(req.user, form.definition, accessConfig)) {
    return res.status(403).json({ error: 'This form is not available to your role.' });
  }
  const collection = form.collection;
  const submitRoles = Array.isArray(form.definition?.roles) && form.definition.roles.length ? form.definition.roles : ['admin', 'supervisor', 'training_lead', 'sr_trainer'];
  if (!submitRoles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Your role cannot submit this form.' });
  }
  const input = objectBody(req.body?.data);
  const data = validateHubSubmission(input, form.definition, req.user);
  data.createdBy = req.user.email;
  data.submittedBy = req.user.email;
  data.createdAt = new Date().toISOString();
  data.status = collection === 'demoRequests' ? 'Pending' : collection === 'materials' ? 'Received' : 'Submitted';
  const row = await insertRow('hub_submissions', {
    id: randomUUID(),
    collection,
    data,
    site: data.site || null,
    lob: data.lob || null,
    status: data.status,
    created_by: req.user.email,
    created_at: data.createdAt,
  });
  clearCache('hub:');
  // Confirmation email is best-effort: the submission is already saved, so mail problems never fail the request.
  const email = await sendHubConfirmation({ form: form.definition, data, user: req.user, deps: { loadTemplates, sendMail: sendPortalEmail } });
  if (email.status !== 'SKIPPED') {
    try { await patchRows('hub_submissions', { id: `eq.${row.id}` }, { data: { ...data, emailStatus: email.status } }); } catch { /* status is informational only */ }
  }
  const warning = email.status.startsWith('FAIL') || email.status.startsWith('SKIPPED - Email is not configured')
    ? 'Saved, but the confirmation email was not sent.' : undefined;
  res.status(201).json({ row: cleanRecord({ ...row, data: { ...data, emailStatus: email.status } }), email: { status: email.status, sent: email.sent, ...(warning ? { warning } : {}) } });
}));

app.get('/api/drive/status', authRequired(), (req, res) => {
  res.json({ upload: driveConfig().enabled, maxBytes: MAX_UPLOAD_BYTES });
});

const uploadLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false });
app.post('/api/drive/upload', originGuard, authRequired(), uploadLimiter, express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES + 1024 }), asyncRoute(async (req, res) => {
  if (!['admin', 'supervisor', 'training_lead', 'sr_trainer'].includes(req.user.role)) return res.status(403).json({ error: 'Your role cannot upload materials.' });
  if (!driveConfig().enabled) return res.status(501).json({ error: 'Google Drive upload is not configured on this server. Paste a Drive link instead.', code: 'DRIVE_NOT_CONFIGURED' });
  const name = safeFileName(decodeURIComponent(String(req.get('x-file-name') || 'material')));
  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const problem = validateUpload({ name, size: buffer.length });
  if (problem) return res.status(400).json({ error: problem });
  const file = await uploadToDrive({ name, mimeType: req.get('x-file-type') || 'application/octet-stream', buffer, description: `Material uploaded by ${req.user.email}` });
  res.status(201).json({ file: { name: file.name, url: file.url } });
}));

app.get('/api/users', authRequired(), userManagerOnly, asyncRoute(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 50));
  const filters = req.user.role === 'admin'
    ? {}
    : { site: req.user.site ? `eq.${req.user.site}` : 'eq.__no_authorized_site__' };
  const search = escapeSearch(req.query.search);
  if (search) filters.or = `(email.ilike.*${search}*,name.ilike.*${search}*,data->>name.ilike.*${search}*)`;
  const cacheKey = `users:${req.user.email}:${JSON.stringify({ filters, page, pageSize })}`;
  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);
  const [rows, total] = await Promise.all([
    listRows('users', filters, { limit: pageSize, offset: (page - 1) * pageSize, order: 'name.asc' }),
    countRows('users', filters),
  ]);
  const result = { rows: rows.map(cleanProfile), page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  cacheSet(cacheKey, result, 10000);
  res.json(result);
}));

app.post('/api/users/:email/deactivate', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
  const email = normalizeEmail(req.params.email);
  if (email === req.user.email) return res.status(400).json({ error: 'You cannot deactivate your own account.' });
  const row = await getUserRow(email);
  if (!row) return res.status(404).json({ error: 'User not found.' });
  const data = { ...(row.data || {}), status: 'Inactive' };
  const result = await patchRows('users', { id: `eq.${row.id}` }, {
    status: 'Inactive',
    data,
    updated_at: new Date().toISOString(),
  });
  clearCache('users:');
  res.json({ user: cleanProfile(result[0]) });
}));

app.get('/api/app-config', authRequired(), asyncRoute(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access is required.' });
  const rows = await listRows('app_config', {}, { limit: 200, order: 'id.asc' });
  res.json({ rows: rows.map((row) => ({ id: row.id, data: row.data, version: row.version, updatedAt: row.updated_at })) });
}));

app.put('/api/app-config/:id', originGuard, authRequired(), adminOnly, asyncRoute(async (req, res) => {
  const id = String(req.params.id || '');
  if (!['portalSettings:main', 'accessConfig:main'].includes(id)) {
    return res.status(400).json({ error: 'This configuration record cannot be edited from this screen.' });
  }
  const input = objectBody(req.body?.data);
  const existing = await listRows('app_config', { id: `eq.${id}` }, { limit: 1 });
  const row = {
    id,
    data: input,
    version: Number(existing[0]?.version || 0) + 1,
    updated_at: new Date().toISOString(),
  };
  const saved = existing[0]
    ? await patchRows('app_config', { id: `eq.${id}` }, { data: row.data, version: row.version, updated_at: row.updated_at })
    : [await insertRow('app_config', row)];
  clearCache('portal-structure');
  res.json({ config: saved[0] });
}));

registerAdminRoutes(app, { authRequired, adminOnly, userManagerOnly, originGuard, asyncRoute, objectBody, clearCache, structure, assessorTitles });

const origin = runtimeEnv.APP_ORIGIN;
if (runtimeEnv.NODE_ENV === 'production' && !origin) {
  throw new Error('APP_ORIGIN must be set to the public app URL in production.');
}
if (runtimeEnv.NODE_ENV === 'production' && origin && !isEdge()) {
  app.use(express.static(path.resolve(root, '../dist'), { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.resolve(root, '../dist/index.html'));
  });
}

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number(error.status) || 500;
  if (status >= 500) console.error('API request failed:', error.message);
  res.status(status).json({
    error: status >= 500 ? 'The request could not be completed. Check the server logs.' : error.message,
  });
});

export default app;

function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    try { cookies[name] = decodeURIComponent(value); } catch { cookies[name] = value; }
  }
  return cookies;
}

async function readFetchBody(request, limit) {
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      const error = new Error('Request body is too large.');
      error.status = 413;
      throw error;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, length);
}

function defineRequestProperties(req, properties) {
  for (const [name, value] of Object.entries(properties)) {
    Object.defineProperty(req, name, { configurable: true, enumerable: true, writable: true, value });
  }
}

function fetchResponse(headers, status, chunks) {
  const body = status === 204 || status === 304 ? null : Buffer.concat(chunks);
  return new Response(body, { status, headers });
}

function createExpressResponse(req, headers, onFinish) {
  const res = new EventEmitter();
  Object.setPrototypeOf(res, app.response);
  res.app = app;
  res.req = req;
  res.locals = {};
  res.statusCode = 200;
  Object.defineProperties(res, {
    headersSent: { value: false, writable: true, configurable: true },
    writableEnded: { value: false, writable: true, configurable: true },
    finished: { value: false, writable: true, configurable: true },
  });
  res._chunks = [];
  res.setHeader = (name, value) => {
    if (String(name).toLowerCase() === 'set-cookie' && Array.isArray(value)) {
      headers.delete(name);
      for (const item of value) headers.append(name, String(item));
    } else {
      headers.set(name, Array.isArray(value) ? value.join(', ') : String(value));
    }
    return res;
  };
  res.getHeader = (name) => headers.get(name);
  res.getHeaderNames = () => [...headers.keys()];
  res.hasHeader = (name) => headers.has(name);
  res.removeHeader = (name) => headers.delete(name);
  res.writeHead = (status, values) => {
    res.statusCode = status;
    if (values && typeof values === 'object') res.set(values);
    return res;
  };
  res.flushHeaders = () => { res.headersSent = true; };
  res.write = (chunk) => {
    if (chunk !== undefined && chunk !== null) res._chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    res.headersSent = true;
    return true;
  };
  res.end = (chunk, _encoding, callback) => {
    if (typeof _encoding === 'function') callback = _encoding;
    if (chunk !== undefined && chunk !== null) res._chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    res.headersSent = true;
    res.writableEnded = true;
    res.finished = true;
    onFinish(fetchResponse(headers, res.statusCode, res._chunks));
    res.emit('finish');
    if (typeof callback === 'function') callback();
    return res;
  };
  return res;
}

/** Bridges the existing Express route stack to the Fetch handler used by Supabase Edge Runtime. */
export async function handlePortalRequest(request, routePath) {
  const requestUrl = new URL(request.url);
  const pathOnly = routePath || requestUrl.pathname;
  const uploadRequest = request.method === 'POST' && pathOnly === '/api/drive/upload';
  const body = await readFetchBody(request, uploadRequest ? MAX_UPLOAD_BYTES + 1024 : 1024 * 1024);
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Vary': 'Origin',
  });
  const origin = request.headers.get('origin') || '';
  if (origin && corsAllowedOrigin(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-View-As, X-Auth-Mode, X-File-Name, X-File-Type');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    headers.set('Access-Control-Max-Age', '600');
  }
  if (origin && runtimeEnv.APP_ORIGIN && !corsAllowedOrigin(origin)) {
    return Response.json({ error: 'Request origin is not allowed.' }, { status: 403, headers });
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

  const requestHeaders = Object.fromEntries(request.headers.entries());
  requestHeaders.host ||= requestUrl.host;
  const req = Readable.from(body.length ? [body] : []);
  Object.setPrototypeOf(req, app.request);
  const socket = {
    remoteAddress: '127.0.0.1',
    encrypted: requestUrl.protocol === 'https:',
  };
  const url = `${pathOnly}${requestUrl.search}`;
  defineRequestProperties(req, {
    app,
    method: request.method,
    url,
    originalUrl: url,
    baseUrl: '',
    headers: requestHeaders,
    socket,
    connection: socket,
    complete: true,
    aborted: false,
    cookies: parseCookies(request.headers.get('cookie') || ''),
    signedCookies: {},
    query: Object.fromEntries(requestUrl.searchParams.entries()),
    params: {},
    route: undefined,
    res: undefined,
    body: {},
  });
  if (body.length && /^(application\/json|application\/[^;]+\+json)(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    try {
      req.body = JSON.parse(body.toString('utf8'));
    } catch {
      return Response.json({ error: 'Invalid JSON request body.' }, { status: 400, headers });
    }
  }

  let response;
  const res = createExpressResponse(req, headers, (result) => { response = result; });
  req.res = res;
  const layers = app._router.stack.filter((layer) => layer.route);
  try {
    for (const layer of layers) {
      if (!layer.match(pathOnly)) continue;
      const method = request.method.toLowerCase();
      if (!layer.route.methods._all && !layer.route.methods[method] &&
          !(method === 'head' && layer.route.methods.get)) continue;
      req.params = { ...layer.params };
      req.route = layer.route;
      const outcome = await new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        res.once('finish', () => finish({ finished: true }));
        try {
          layer.handle_request(req, res, (error) => finish({ error }));
        } catch (error) {
          finish({ error });
        }
      });
      if (outcome.error && outcome.error !== 'route' && outcome.error !== 'router') throw outcome.error;
      if (outcome.finished || res.writableEnded) {
        if (!response) throw new Error('Portal route ended without producing a Fetch response.');
        return response;
      }
    }
  } catch (error) {
    if (res.headersSent) throw error;
    const status = Number(error?.status) || 500;
    if (status >= 500) console.error('Portal API request failed:', error?.message || String(error));
    return Response.json({
      error: status >= 500 ? 'The request could not be completed. Check the Edge Function logs.' : error.message,
    }, { status, headers });
  }
  return Response.json({ error: 'Not found.' }, { status: 404, headers });
}

if (!isEdge()) {
  app.listen(port, () => {
    console.log(`Training Portal API listening on http://localhost:${port}`);
    logMailerStatus();
  });
} else {
  logMailerStatus();
}
