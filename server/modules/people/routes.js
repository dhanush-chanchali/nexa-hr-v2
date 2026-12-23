import { Router } from "express";
import { z } from "zod";
import { all, get, insert, run, tx, update } from "../../db/connection.js";
import { assertReach, can } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { istDate } from "../../lib/dates.js";
import { mask, sendCsv } from "../../lib/format.js";
import { notify } from "../../lib/notify.js";
import { amount, date, email, optionalText, text } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { badRequest, conflict, forbidden, notFound, parse } from "../../middleware/errors.js";
import * as people from "./service.js";

export const router = Router();

const employee = z.object({
  name: text(100), email, department: text(60), designation: text(100), location: text(60),
  phone: optionalText(30), reports_to: optionalText(20), salary: amount.optional(), join_date: date.optional(),
  employment_type: z.enum(["Full-time", "Part-time", "Contract", "Intern"]).optional(),
  gender: z.enum(["Female", "Male", "Other"]).nullish(),
});

router.get("/employees", (req, res) => {
  const query = parse(z.object({ dept: z.string().max(60).optional(), search: z.string().max(100).optional(), status: z.enum(["Active", "Inactive", "All"]).optional() }), req.query);
  if (query.status && query.status !== "Active" && !can(req.user, "employees:read", "org")) throw forbidden();
  res.json(people.listEmployees(req.user, query));
});

router.get("/employees/:id", (req, res) => res.json(people.getEmployee(req.user, req.params.id)));

router.post("/employees", allow("employees:write", "org"), (req, res) => {
  const body = parse(employee, req.body);
  people.checkDepartment(body.department);
  people.checkManager(null, body.reports_to);
  // Setting pay needs its own permission. Without it the salary stays at zero until payroll sets it.
  if (body.salary && !can(req.user, "salary:write", "org")) throw forbidden("Ask a payroll admin to set the salary");
  if (get("SELECT 1 AS x FROM employees WHERE email = ? COLLATE NOCASE", body.email)) throw conflict("Someone already uses that email address");
  const id = people.nextEmployeeId();
  const joined = body.join_date || istDate();
  const password = tx(() => {
    insert("employees", { id, name: body.name, email: body.email, department: body.department, designation: body.designation, location: body.location, phone: body.phone, reports_to: body.reports_to, salary: 0, status: "Active", role: "employee", join_date: joined, employment_type: body.employment_type || "Full-time", gender: body.gender });
    insert("employee_private", { emp_id: id });
    people.recordJob(id, "Joined", req.user.emp_id, joined);
    if (body.salary) people.setSalary(id, body.salary, "Joining salary", req.user.emp_id, joined);
    audit(req, "CREATE", "employee", id, null, people.getEmployee(req.user, id));
    notify(body.reports_to, "People", "New team member", `${body.name} joins your team as ${body.designation}.`, "/admin/employees");
    return people.createAccount(id, body.email);
  });
  res.status(201).json({ employee: people.getEmployee(req.user, id), temporary_password: password });
});

router.put("/employees/:id", allow("employees:write", "org"), (req, res) => {
  const { id } = req.params;
  const before = get("SELECT * FROM employees WHERE id = ?", id);
  if (!before) throw notFound("Employee not found");
  const { salary, ...changes } = parse(employee.partial(), req.body);
  if (changes.department) people.checkDepartment(changes.department);
  if ("reports_to" in changes) people.checkManager(id, changes.reports_to);
  if (salary !== undefined && salary !== before.salary) {
    if (!can(req.user, "salary:write", "org")) throw forbidden("Only payroll admins can change a salary");
    if (id === req.user.emp_id) throw forbidden("You can't change your own salary");
  }
  if (changes.email && get("SELECT 1 AS x FROM employees WHERE email = ? COLLATE NOCASE AND id <> ?", changes.email, id)) throw conflict("Someone already uses that email address");
  for (const key of Object.keys(changes)) if (changes[key] === undefined) delete changes[key];
  tx(() => {
    update("employees", changes, "id = ?", id);
    if (changes.email) run("UPDATE users SET email = ? WHERE emp_id = ?", changes.email, id);
    const moved = ["department", "designation", "location", "reports_to"].some((k) => k in changes && changes[k] !== before[k]);
    if (moved) people.recordJob(id, "Job details changed", req.user.emp_id);
    if (salary !== undefined && salary !== before.salary) people.setSalary(id, salary, "Salary revised", req.user.emp_id);
    const after = get("SELECT * FROM employees WHERE id = ?", id);
    const changed = Object.keys(after).filter((k) => after[k] !== before[k]);
    if (changed.length) audit(req, "UPDATE", "employee", id, Object.fromEntries(changed.map((k) => [k, before[k]])), Object.fromEntries(changed.map((k) => [k, after[k]])));
  });
  res.json(people.getEmployee(req.user, id));
});

// Nobody is ever erased: their pay and attendance history has to stay.
router.delete("/employees/:id", allow("employees:write", "org"), (req, res) => {
  const { id } = req.params;
  const target = get("SELECT * FROM employees WHERE id = ?", id);
  if (!target) throw notFound("Employee not found");
  if (id === req.user.emp_id) throw badRequest("You can't deactivate your own account");
  const admins = people.activeSuperAdmins();
  if (admins.includes(id) && !req.user.roles.includes("super_admin")) throw forbidden();
  if (admins.length === 1 && admins[0] === id) throw badRequest("This is the only super admin, so the account has to stay active");
  const reports = get("SELECT COUNT(*) AS n FROM employees WHERE reports_to = ? AND status = 'Active'", id).n;
  if (reports) throw badRequest(`${reports} ${reports === 1 ? "person reports" : "people report"} to ${target.name}. Move them to another manager first.`);
  tx(() => {
    people.deactivate(id);
    people.recordJob(id, "Left the company", req.user.emp_id);
    audit(req, "DEACTIVATE", "employee", id, { status: target.status }, { status: "Inactive" });
  });
  res.json({ message: `${target.name} no longer has access` });
});

router.get("/employees/:id/history", (req, res) => {
  assertReach(req.user, "employees:read", req.params.id);
  res.json(all("SELECT department, designation, location, reports_to, status, effective_from, effective_to, reason FROM job_history WHERE emp_id = ? ORDER BY effective_from DESC, id DESC", req.params.id));
});

router.get("/employees/:id/compensation", (req, res) => {
  assertReach(req.user, "salary:read", req.params.id);
  res.json({
    current: get("SELECT salary FROM employees WHERE id = ?", req.params.id).salary,
    history: all("SELECT monthly_gross, effective_from, effective_to, reason FROM salary_history WHERE emp_id = ? ORDER BY effective_from DESC, id DESC", req.params.id),
  });
});

// ── Personal details ──
const SENSITIVE = ["pan", "aadhaar", "uan", "esic", "bank_account"];
const personal = z.object({
  phone: optionalText(30), dob: date.nullish(), gender: z.enum(["Female", "Male", "Other"]).nullish(),
  personal_email: z.union([email, z.literal("")]).nullish().transform((v) => v || null), address: optionalText(300), blood_group: optionalText(5),
  emergency_name: optionalText(100), emergency_relation: optionalText(50), emergency_phone: optionalText(30),
});

router.get("/employees/:id/personal", (req, res) => {
  assertReach(req.user, "pii:read", req.params.id);
  const row = get("SELECT p.*, e.phone, e.gender FROM employees e LEFT JOIN employee_private p ON p.emp_id = e.id WHERE e.id = ?", req.params.id);
  for (const key of SENSITIVE) row[key] = mask(row[key]);
  res.json(row);
});

router.put("/me/personal", (req, res) => {
  const { phone, gender, ...rest } = parse(personal, req.body);
  const id = req.user.emp_id;
  tx(() => {
    const before = get("SELECT * FROM employee_private WHERE emp_id = ?", id);
    if (!before) insert("employee_private", { emp_id: id });
    update("employees", { phone, gender: gender ?? null }, "id = ?", id);
    update("employee_private", rest, "emp_id = ?", id);
    const changed = Object.keys(rest).filter((k) => (before?.[k] ?? null) !== (rest[k] ?? null));
    // The log says which personal details changed, not what they were.
    audit(req, "UPDATE", "personal_details", id, null, { changed });
  });
  res.json({ message: "Your details are saved" });
});

// Shows one full value and records that it was looked at.
router.post("/employees/:id/reveal", (req, res) => {
  const { field } = parse(z.object({ field: z.enum(SENSITIVE) }), req.body);
  assertReach(req.user, "pii:read", req.params.id);
  const value = get(`SELECT ${field} AS value FROM employee_private WHERE emp_id = ?`, req.params.id)?.value;
  audit(req, "PII_REVEALED", "employee", req.params.id, null, { field });
  res.json({ value: value || null });
});

// ── Departments and locations ──
router.get("/departments", (req, res) => {
  const rows = all(`
    SELECT d.dept_id, d.name, d.code, d.budget, COUNT(e.id) AS headcount, COALESCE(SUM(e.salary), 0) AS total_payroll
    FROM departments d LEFT JOIN employees e ON e.department = d.name AND e.status = 'Active' GROUP BY d.dept_id ORDER BY headcount DESC, d.name`);
  const pay = can(req.user, "salary:read", "org") || can(req.user, "payroll:read", "org");
  res.json(rows.map(({ budget, total_payroll, ...d }) => (pay ? { ...d, budget, total_payroll } : d)));
});

const department = z.object({ name: text(60), code: text(8).transform((v) => v.toUpperCase()) });
router.post("/departments", allow("org:write", "org"), (req, res) => {
  const body = parse(department, req.body);
  if (get("SELECT 1 AS x FROM departments WHERE name = ? COLLATE NOCASE", body.name)) throw conflict("That department already exists");
  tx(() => audit(req, "CREATE", "department", insert("departments", body), null, body));
  res.status(201).json(body);
});
router.put("/departments/:id", allow("org:write", "org"), (req, res) => {
  const body = parse(department, req.body);
  const before = get("SELECT name, code FROM departments WHERE dept_id = ?", req.params.id);
  if (!before) throw notFound("Department not found");
  if (get("SELECT 1 AS x FROM departments WHERE name = ? COLLATE NOCASE AND dept_id <> ?", body.name, req.params.id)) throw conflict("That department already exists");
  tx(() => {
    update("departments", body, "dept_id = ?", req.params.id);
    run("UPDATE employees SET department = ? WHERE department = ?", body.name, before.name);
    audit(req, "UPDATE", "department", req.params.id, before, body);
  });
  res.json(body);
});

router.get("/locations", (req, res) => res.json(all("SELECT id, name, state FROM locations ORDER BY name")));

// ── Access ──
router.get("/roles", allow("users:manage", "org"), (req, res) => res.json(all("SELECT id, name, description FROM roles")));
router.get("/employees/:id/access", allow("users:manage", "org"), (req, res) => {
  const account = get("SELECT id, email, disabled, totp_enabled, last_login_at FROM users WHERE emp_id = ?", req.params.id);
  if (!account) throw notFound("This person doesn't have a sign-in yet");
  res.json({ ...account, roles: all("SELECT role_id FROM user_roles WHERE user_id = ?", account.id).map((r) => r.role_id) });
});
router.put("/employees/:id/access", allow("users:manage", "org"), (req, res) => {
  const { roles } = parse(z.object({ roles: z.array(z.string()).min(1, "needs at least one role") }), req.body);
  const wanted = [...new Set(roles)];
  const account = get("SELECT id FROM users WHERE emp_id = ?", req.params.id);
  if (!account) throw notFound("This person doesn't have a sign-in yet");
  if (wanted.some((r) => !get("SELECT 1 AS x FROM roles WHERE id = ?", r))) throw badRequest("Pick roles from the list");
  if (req.params.id === req.user.emp_id) throw badRequest("Ask another super admin to change your own access");
  const admins = people.activeSuperAdmins();
  if (admins.length === 1 && admins[0] === req.params.id && !wanted.includes("super_admin")) throw badRequest("Someone has to stay super admin");
  tx(() => {
    const before = all("SELECT role_id FROM user_roles WHERE user_id = ?", account.id).map((r) => r.role_id);
    run("DELETE FROM user_roles WHERE user_id = ?", account.id);
    for (const role of wanted) insert("user_roles", { user_id: account.id, role_id: role });
    audit(req, "ACCESS_CHANGED", "user", req.params.id, { roles: before }, { roles: wanted });
  });
  res.json({ roles: wanted });
});

router.get("/system/export-csv", allow("reports:read", "org"), (req, res) => {
  const rows = people.listEmployees(req.user, { status: "All" });
  const withPay = can(req.user, "salary:read", "org");
  audit(req, "EXPORT", "employees", null, null, { rows: rows.length, with_salary: withPay });
  sendCsv(res, `nexa-hr-employees-${istDate()}.csv`,
    ["ID", "Name", "Email", "Department", "Designation", "Location", "Status", "Joined", "Phone", ...(withPay ? ["Monthly salary"] : [])],
    rows.map((e) => [e.id, e.name, e.email, e.department, e.designation, e.location, e.status, e.join_date, e.phone, ...(withPay ? [e.salary] : [])]));
});

