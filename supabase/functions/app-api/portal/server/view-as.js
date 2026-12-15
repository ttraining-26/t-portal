// Admin "View as" decision logic. Pure so it can be tested: the HTTP layer only supplies the facts.
const lc = (value) => String(value || '').trim().toLowerCase();

/**
 * Returns { action: 'none' } when no preview is requested, otherwise
 * { action: 'deny', status, error, code } or { action: 'lookup', email }.
 * Reads (GET/HEAD) may be answered as the target; every write is refused so nothing ever runs with a spoofed identity.
 */
export function decideViewAs({ user, header, method }) {
  const target = lc(header);
  if (!target || target === lc(user?.email)) return { action: 'none' };
  if (user?.role !== 'admin') return { action: 'deny', status: 403, error: 'View as is only available to admins.', code: 'VIEW_AS_FORBIDDEN' };
  if (!['GET', 'HEAD'].includes(String(method).toUpperCase())) {
    return { action: 'deny', status: 403, error: 'Preview mode is read-only. Exit "View as" to make changes.', code: 'VIEW_AS_READ_ONLY' };
  }
  return { action: 'lookup', email: target };
}

export function previewUser(admin, target) {
  return { ...target, viewAs: { admin: { email: admin.email, name: admin.name }, target: { email: target.email, name: target.name, role: target.role } } };
}
