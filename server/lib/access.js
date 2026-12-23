import { all, get } from "../db/connection.js";
import { forbidden, notFound } from "../middleware/errors.js";

const WIDTH = { self: 1, team: 2, org: 3 };

// { "leave:approve": "team", ... } using the widest scope any of the user's roles gives.
export function permissionsFor(userId) {
  const rows = all("SELECT rp.permission, rp.scope FROM role_permissions rp JOIN user_roles ur ON ur.role_id = rp.role_id WHERE ur.user_id = ?", userId);
  const result = {};
  for (const { permission, scope } of rows) {
    if (WIDTH[scope] > (WIDTH[result[permission]] || 0)) result[permission] = scope;
  }
  return result;
}

export const can = (user, permission, scope = "self") => (WIDTH[user.permissions[permission]] || 0) >= WIDTH[scope];

// Everyone below this person in the reporting tree. UNION also stops a reporting loop.
export function teamOf(empId) {
  return all(`
    WITH RECURSIVE team(id) AS (
      SELECT id FROM employees WHERE reports_to = ?
      UNION SELECT e.id FROM employees e JOIN team t ON e.reports_to = t.id
    ) SELECT id FROM team WHERE id <> ?`, empId, empId).map((r) => r.id);
}

// May this user use `permission` on this employee's records?
export function canReach(user, permission, empId) {
  const scope = user.permissions[permission];
  if (scope === "org") return true;
  if (!scope) return false;
  if (empId === user.emp_id) return true;
  return scope === "team" && teamOf(user.emp_id).includes(empId);
}

export function assertReach(user, permission, empId) {
  if (!get("SELECT 1 AS x FROM employees WHERE id = ?", empId)) throw notFound("Employee not found");
  if (!canReach(user, permission, empId)) throw forbidden();
}

// SQL condition for a list. view "team" means everything the user may see; anything else is just their own.
export function scopeFilter(user, permission, view, column) {
  const scope = user.permissions[permission];
  if (!scope) throw forbidden();
  if (view !== "team" || scope === "self") return { sql: `${column} = ?`, params: [user.emp_id] };
  if (scope === "org") return { sql: "1 = 1", params: [] };
  const team = teamOf(user.emp_id);
  return { sql: team.length ? `${column} IN (${team.map(() => "?").join(", ")})` : "0 = 1", params: team };
}
