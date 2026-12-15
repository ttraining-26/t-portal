// Maps a signed-in Training Portal user (public.users) onto the simulator's staff model, so the portal login is the
// only staff login. Pure functions: no I/O, covered by tests/bridge.test.ts.

/** Portal role -> simulator role. Unknown or unlisted roles get no simulator access at all. */
export const PORTAL_TO_SIMULATOR_ROLE: Readonly<Record<string, string>> = Object.freeze({
  admin: "admin",
  supervisor: "co_admin",
  site_supervisor: "site_manager",
  training_lead: "trainer",
  sr_trainer: "trainer",
  trainer: "trainer"
});

export function normalizePortalRole(role: unknown): string {
  return String(role ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

export function simulatorRoleFor(portalRole: unknown): string | null {
  const key = normalizePortalRole(portalRole);
  // Own keys only: "constructor" or "__proto__" must never resolve through the prototype chain.
  return Object.hasOwn(PORTAL_TO_SIMULATOR_ROLE, key) ? PORTAL_TO_SIMULATOR_ROLE[key] : null;
}

export interface PortalIdentity {
  email: string;
  name?: string;
  role: string;
  site?: string;
  scope?: string;
  status?: string;
}

export interface BridgedStaff {
  staff_id: string;
  user_number: null;
  name: string;
  role: string;
  portal_role: string;
  department: string;
  site: string;
  scope: string;
  title: string;
  login_email: string;
  status: string;
  active: boolean;
  access_restricted: boolean;
  portal: true;
}

/** A portal user as a simulator staff record; null when the portal role has no simulator access. */
export function bridgeStaff(identity: PortalIdentity, defaultDepartment: string): BridgedStaff | null {
  const email = String(identity.email ?? "").trim().toLowerCase();
  const role = simulatorRoleFor(identity.role);
  if (!email || !role) return null;
  const site = String(identity.site ?? "").trim();
  const allSites = site.toLowerCase() === "all";
  return {
    staff_id: email,
    user_number: null,
    name: String(identity.name || email.split("@")[0]),
    role,
    portal_role: normalizePortalRole(identity.role),
    department: defaultDepartment,
    site: allSites ? "" : site,
    scope: allSites ? "all" : String(identity.scope ?? "site").trim().toLowerCase() || "site",
    title: "",
    login_email: email,
    status: String(identity.status || "Active"),
    active: String(identity.status || "Active").trim().toLowerCase() === "active",
    access_restricted: false,
    portal: true
  };
}

/** Actions that manage the legacy `staff` table. With one user system they live in the portal's Settings page. */
export const LEGACY_STAFF_ADMIN_ACTIONS: ReadonlySet<string> = new Set([
  "save-staff", "save-staff-bulk", "delete-user", "update-user-status",
  "issue-initial-password", "change-password", "request-password-reset", "reset-password"
]);

export function isPortalStaff(staff: unknown): boolean {
  return Boolean(staff && typeof staff === "object" && (staff as { portal?: unknown }).portal === true);
}
