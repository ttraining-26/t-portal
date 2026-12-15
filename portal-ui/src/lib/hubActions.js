// Client mirror of server/hub-actions.js permission + status rules (the server is still the authority).
export const DEFAULT_STATUSES = {
  demoRequests: ['Pending', 'Scheduled', 'Completed', 'Rejected'],
  materials: ['Received', 'Under review', 'Approved', 'Needs changes'],
  activities: ['Submitted', 'Reviewed', 'Flagged', 'Closed'],
};
export const CUSTOM_STATUSES = ['Submitted', 'Reviewed', 'Closed'];

export function statusesFor(collection, form) {
  if (Array.isArray(form?.statuses) && form.statuses.length) return form.statuses.map(String);
  return DEFAULT_STATUSES[collection] || CUSTOM_STATUSES;
}

export function canDo(portalPermissions, user, action) {
  if (!user) return false;
  const sends = action === 'sendReminders' || action === 'sendFeedbackEmail' || action === 'resendEmail';
  if (sends && user.permissions?.canSendEmail === false) return false;
  if (user.role === 'admin') return true;
  const key = action === 'resendEmail' ? 'editStatus' : action;
  return (portalPermissions?.[key] || ['admin', 'supervisor']).includes(user.role);
}

export const canExport = (user) => user?.role === 'admin' || user?.permissions?.canExportCSV === true;
