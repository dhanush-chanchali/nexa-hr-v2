import { all, get, insert, run, update } from "../../db/connection.js";
import { canReach, teamOf } from "../../lib/access.js";
import { hashPassword, temporaryPassword } from "../../lib/crypto.js";
import { istDate } from "../../lib/dates.js";
import { endAllSessions } from "../../middleware/auth.js";
import { badRequest, notFound } from "../../middleware/errors.js";

const DIRECTORY = "id, name, email, department, designation, location, phone, status, role, reports_to, join_date, employment_type, work_mode, grade";

// Everyone can see the directory. Salary is added only on rows this person may see it for.
export function listEmployees(user, { dept, search, status = "Active" } = {}) {
  const where = [];
  const params = [];
  if (status !== "All") { where.push("status = ?"); params.push(status); }
  if (dept && dept !== "All") { where.push("department = ?"); params.push(dept); }
  if (search) { where.push("(name LIKE ? OR designation LIKE ? OR email LIKE ?)"); params.push(...Array(3).fill(`%${search}%`)); }
  const rows = all(`SELECT ${DIRECTORY}, salary FROM employees ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY id`, ...params);
  const scope = user.permissions["salary:read"];
  const team = scope === "team" ? new Set(teamOf(user.emp_id)) : null;
  return rows.map(({ salary, ...e }) => (scope === "org" || (scope && e.id === user.emp_id) || team?.has(e.id) ? { ...e, salary } : e));
}

export function getEmployee(user, id) {
  const row = get(`SELECT ${DIRECTORY}, gender, salary FROM employees WHERE id = ?`, id);
  if (!row) throw notFound("Employee not found");
  const { salary, gender, ...e } = row;
  if (canReach(user, "salary:read", id)) e.salary = salary;
  if (canReach(user, "pii:read", id)) e.gender = gender;
  return e;
}

// Closes the current history row and opens a new one from today.
export function recordJob(empId, reason, changedBy, from = istDate()) {
  const e = get("SELECT * FROM employees WHERE id = ?", empId);
  run("UPDATE job_history SET effective_to = ? WHERE emp_id = ? AND effective_to IS NULL", from, empId);
  insert("job_history", { emp_id: empId, department: e.department, designation: e.designation, location: e.location, reports_to: e.reports_to, status: e.status, effective_from: from, reason, changed_by: changedBy });
}

export function setSalary(empId, monthly, reason, changedBy, from = istDate()) {
  run("UPDATE salary_history SET effective_to = ? WHERE emp_id = ? AND effective_to IS NULL", from, empId);
  insert("salary_history", { emp_id: empId, monthly_gross: monthly, effective_from: from, reason, changed_by: changedBy });
  update("employees", { salary: monthly }, "id = ?", empId);
}

export function checkManager(empId, managerId) {
  if (!managerId) return;
  if (!get("SELECT 1 AS x FROM employees WHERE id = ? AND status = 'Active'", managerId)) throw badRequest("Pick a manager who still works here", { reports_to: "isn't available" });
  if (empId && (managerId === empId || teamOf(empId).includes(managerId))) {
    throw badRequest("Someone can't report to themselves or to a person on their own team", { reports_to: "would create a loop" });
  }
}

export function checkDepartment(name) {
  if (!get("SELECT 1 AS x FROM departments WHERE name = ?", name)) throw badRequest("Pick a department from the list", { department: "doesn't exist" });
}

export function nextEmployeeId() {
  const { n } = get("SELECT MAX(CAST(substr(id, 5) AS INTEGER)) AS n FROM employees WHERE id LIKE 'EMP-%'");
  return `EMP-${Math.max(1000, n || 0) + 1}`;
}

// Creates the sign-in for a new employee and returns the one-time password.
export function createAccount(empId, email, roles = ["employee"]) {
  const password = temporaryPassword();
  const userId = insert("users", { emp_id: empId, email, password_hash: hashPassword(password), must_change_password: 1, created_at: new Date().toISOString() });
  for (const role of roles) insert("user_roles", { user_id: userId, role_id: role });
  return password;
}

export function deactivate(empId) {
  const account = get("SELECT id FROM users WHERE emp_id = ?", empId);
  update("employees", { status: "Inactive", exit_date: istDate() }, "id = ?", empId);
  if (account) {
    update("users", { disabled: 1 }, "id = ?", account.id);
    endAllSessions(account.id);
  }
}

export const activeSuperAdmins = () => all(`
  SELECT u.emp_id FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN employees e ON e.id = u.emp_id
  WHERE ur.role_id = 'super_admin' AND u.disabled = 0 AND e.status = 'Active'`).map((r) => r.emp_id);
