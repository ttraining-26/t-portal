import test from "node:test";
import assert from "node:assert/strict";
import {
  LEGACY_STAFF_ADMIN_ACTIONS, PORTAL_TO_SIMULATOR_ROLE, bridgeStaff, isPortalStaff, simulatorRoleFor
} from "../supabase/functions/app-api/bridge.ts";

test("portal roles map onto simulator roles", () => {
  assert.equal(simulatorRoleFor("admin"), "admin");
  assert.equal(simulatorRoleFor("supervisor"), "co_admin");
  assert.equal(simulatorRoleFor("site_supervisor"), "site_manager");
  for (const role of ["training_lead", "sr_trainer", "trainer"]) assert.equal(simulatorRoleFor(role), "trainer");
  assert.equal(simulatorRoleFor(" Site-Supervisor "), "site_manager");
});

test("unknown or missing portal roles get no simulator access", () => {
  for (const role of ["", undefined, null, "hr", "agent", "superadmin", "__proto__", "constructor"]) {
    assert.equal(simulatorRoleFor(role as string), null, String(role));
  }
  assert.equal(Object.isFrozen(PORTAL_TO_SIMULATOR_ROLE), true);
});

test("bridgeStaff keys everything by lower-cased e-mail and marks the record as portal-sourced", () => {
  const staff = bridgeStaff({ email: " Ahmed.Abdelhamid.3@Talabat.com ", name: "Ahmed Tarek", role: "admin", site: "All" }, "Customer Care");
  assert.ok(staff);
  assert.equal(staff.staff_id, "ahmed.abdelhamid.3@talabat.com");
  assert.equal(staff.role, "admin");
  assert.equal(staff.portal_role, "admin");
  assert.equal(staff.site, "");
  assert.equal(staff.scope, "all");
  assert.equal(staff.active, true);
  assert.equal(isPortalStaff(staff), true);
});

test("inactive portal users are bridged as inactive", () => {
  const staff = bridgeStaff({ email: "a@x.com", role: "trainer", status: "Inactive" }, "Customer Care");
  assert.equal(staff?.active, false);
});

test("bridgeStaff refuses users without an e-mail or a mapped role", () => {
  assert.equal(bridgeStaff({ email: "", role: "admin" }, "Customer Care"), null);
  assert.equal(bridgeStaff({ email: "a@x.com", role: "hr" }, "Customer Care"), null);
});

test("legacy staff-management actions are blocked for portal sessions and cover every password path", () => {
  for (const action of ["save-staff", "save-staff-bulk", "delete-user", "update-user-status", "issue-initial-password", "change-password", "reset-password"]) {
    assert.ok(LEGACY_STAFF_ADMIN_ACTIONS.has(action), action);
  }
  assert.equal(LEGACY_STAFF_ADMIN_ACTIONS.has("create-room"), false);
  assert.equal(isPortalStaff({ staff_id: "STF_01" }), false);
  assert.equal(isPortalStaff(null), false);
});
