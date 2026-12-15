export const ROLES = ['admin', 'supervisor', 'site_supervisor', 'training_lead', 'sr_trainer', 'trainer'];

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function isAdmin(user) {
  return user?.role === 'admin';
}

export function canManageUsers(user) {
  return isAdmin(user) || user?.permissions?.canManageUsers === true;
}

export function canSubmitObservation(user) {
  return user?.permissions?.canSubmitTOF !== false &&
    ['admin', 'supervisor', 'training_lead', 'sr_trainer'].includes(user?.role);
}

export function canEditSubmission(user) {
  return isAdmin(user) || (user?.role === 'supervisor' && user.scope === 'in-house');
}

export function recordInScope(record, user, teamEmails = []) {
  if (!user) return false;
  if (user.role === 'supervisor' && user.scope === 'in-house') return true;
  const recordSite = String(record.site || record.siteId || '').trim().toLowerCase();
  const recordLob = String(record.lob || '').trim().toLowerCase();
  if (user.allowedSites?.length && !user.allowedSites.some((site) => String(site).trim().toLowerCase() === recordSite)) return false;
  if (user.allowedLOBs?.length && !user.allowedLOBs.some((lob) => String(lob).trim().toLowerCase() === recordLob)) return false;

  const site = recordSite;
  const userSite = String(user.site || '').trim().toLowerCase();
  const trainerEmail = normalizeEmail(record.trainerEmail || record.trainer_email);
  const assessorEmail = normalizeEmail(record.assessorEmail || record.assessor_email || record.email || record.submittedBy);
  const submittedBy = normalizeEmail(record.submittedBy || record.email || record.assessorEmail || record.assessor_email);

  if (user.role === 'admin') return true;
  if (user.role === 'supervisor') {
    if (user.permissions?.canViewTeamData) return teamEmails.includes(submittedBy);
    if (user.permissions?.canViewOwnDataOnly) return submittedBy === normalizeEmail(user.email);
    return false;
  }
  if (user.role === 'site_supervisor' || user.role === 'training_lead') {
    return userSite ? site === userSite : Boolean(user.allowedSites?.some((allowed) =>
      String(allowed).trim().toLowerCase() === site));
  }
  if (user.role === 'sr_trainer') return submittedBy === normalizeEmail(user.email);
  if (user.role === 'trainer') return trainerEmail === normalizeEmail(user.email);
  if (user.permissions?.canViewAllData) return true;
  if (user.permissions?.canViewTeamData) return teamEmails.includes(submittedBy);
  if (user.permissions?.canViewOwnDataOnly) {
    return [submittedBy, trainerEmail, assessorEmail].includes(normalizeEmail(user.email));
  }
  return false;
}

export function requireSiteAccess(user, site) {
  const normalizedSite = String(site || '').trim().toLowerCase();
  if (user.allowedSites?.length &&
      !user.allowedSites.some((allowed) => String(allowed).trim().toLowerCase() === normalizedSite)) {
    const error = new Error('You are not authorized to access this site.');
    error.status = 403;
    throw error;
  }
  if (['admin', 'supervisor'].includes(user.role)) return;
  const allowed = user.allowedSites?.some((value) =>
    String(value).trim().toLowerCase() === normalizedSite);
  if (user.site) {
    if (normalizedSite === user.site.toLowerCase()) return;
  } else if (allowed) {
    return;
  }
  if (user.site || !allowed) {
    const error = new Error('You are not authorized to access this site.');
    error.status = 403;
    throw error;
  }
}

export function requirePermission(user, permission) {
  if (isAdmin(user) || user?.permissions?.[permission] === true) return;
  const error = new Error('You are not authorized to perform this action.');
  error.status = 403;
  throw error;
}
