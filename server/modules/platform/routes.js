// Home screens, notifications, settings, activity log, analytics and the AI assistant.
import { Router } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { all, get, run, tx, update } from "../../db/connection.js";
import { can, scopeFilter } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { addDays, istDate } from "../../lib/dates.js";
import { sendCsv } from "../../lib/format.js";
import { text } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { HttpError, notFound, parse } from "../../middleware/errors.js";
import { rateLimit } from "../../middleware/security.js";
import { todayBoard } from "../attendance/service.js";
import { balances } from "../leave/service.js";
import { readSlip } from "../payroll/service.js";
import { flightRisk, workforce } from "./analytics.js";

export const router = Router();

// ── Home ──
router.get("/dashboard/me", (req, res) => {
  const { user } = req;
  const today = istDate();
  const slip = can(user, "salary:read") && get("SELECT p.*, r.pay_date FROM payslips p JOIN payroll_runs r ON r.id = p.run_id WHERE p.emp_id = ? ORDER BY p.month DESC LIMIT 1", user.emp_id);
  const [y, md] = [today.slice(0, 4), today.slice(5)];
  res.json({
    balances: can(user, "leave:read") ? balances(user.emp_id, y).filter((b) => b.quota !== null && b.quota <= 30) : [],
    payslip: slip ? readSlip(slip) : null,
    holidays: all("SELECT id, name, date, optional FROM holidays WHERE date >= ? ORDER BY date LIMIT 3", today),
    leave: can(user, "leave:read") ? all("SELECT id, type, start_date, end_date, days, status FROM leaves WHERE emp_id = ? AND end_date >= ? AND status IN ('Pending', 'Approved') ORDER BY start_date LIMIT 3", user.emp_id, today) : [],
    out: all("SELECT e.id, e.name, e.department, l.end_date FROM leaves l JOIN employees e ON e.id = l.emp_id WHERE l.status = 'Approved' AND e.status = 'Active' AND ? BETWEEN l.start_date AND l.end_date ORDER BY e.name", today),
    goals: can(user, "goals:read") ? all("SELECT id, title, progress, target_date FROM goals WHERE emp_id = ? AND progress < 100 ORDER BY target_date LIMIT 3", user.emp_id) : [],
    courses: all("SELECT t.title, n.progress, n.due_date FROM enrollments n JOIN trainings t ON t.id = n.training_id WHERE n.emp_id = ? AND n.completed_at IS NULL AND n.due_date IS NOT NULL ORDER BY n.due_date LIMIT 2", user.emp_id),
    announcement: get("SELECT id, title, content, author, created_at FROM announcements ORDER BY pinned DESC, created_at DESC, id DESC LIMIT 1") || null,
    anniversaries: all("SELECT id, name, department, join_date FROM employees WHERE status = 'Active' AND substr(join_date, 6) BETWEEN ? AND ? AND substr(join_date, 1, 4) < ? ORDER BY substr(join_date, 6) LIMIT 4", md, md > "12-24" ? "12-31" : addDays(today, 7).slice(5), y),
  });
});

const count = (user, permission, table, condition) => {
  if (!can(user, permission, "team")) return null;
  const scope = scopeFilter(user, permission, "team", "emp_id");
  return get(`SELECT COUNT(*) AS n FROM ${table} WHERE ${condition} AND emp_id <> ? AND ${scope.sql}`, user.emp_id, ...scope.params).n;
};

router.get("/dashboard/team", (req, res) => {
  const { user } = req;
  const today = istDate();
  const reach = can(user, "attendance:read", "team") ? scopeFilter(user, "attendance:read", "team", "id") : null;
  const people = reach ? all(`SELECT id, name, department FROM employees WHERE status = 'Active' AND ${reach.sql}`, ...reach.params) : [];
  const attendance = {};
  for (const p of todayBoard(people.map((e) => e.id))) attendance[p.status] = (attendance[p.status] || 0) + 1;
  const departments = {};
  for (const p of people) departments[p.department] = (departments[p.department] || 0) + 1;
  const pending = [
    ["Leave requests", count(user, "leave:approve", "leaves", "status = 'Pending'"), "/admin/leave"],
    ["Expense claims", count(user, "expense:approve", "expenses", "status = 'Pending'"), "/admin/expenses"],
    ["Travel requests", count(user, "travel:approve", "travel_requests", "status = 'Pending'"), "/admin/travel"],
    ["Timesheets", count(user, "timesheet:read", "timesheets", "status = 'Submitted'"), "/admin/timesheets"],
    ["Open HR tickets", can(user, "helpdesk:manage", "org") && user.roles.some((r) => ["super_admin", "hr_admin"].includes(r)) ? count(user, "helpdesk:manage", "hr_requests", "status <> 'Resolved'") : null, "/admin/hr-requests"],
    ["Exits to clear", can(user, "clearance:hr", "org") || can(user, "clearance:it", "org") || can(user, "clearance:finance", "org") ? count(user, "exit:read", "exit_requests", "status = 'Under Review'") : null, "/admin/exit"],
    ["Active candidates", can(user, "recruitment:read", "org") ? get("SELECT COUNT(*) AS n FROM recruitment WHERE stage NOT IN ('Hired', 'Rejected')").n : null, "/admin/recruitment"],
  ].filter(([, n]) => n !== null).map(([label, n, path]) => ({ label, count: n, path }));
  res.json({
    headcount: people.length, attendance,
    departments: Object.entries(departments).map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count),
    pending,
    payroll: can(user, "payroll:read", "org") ? all("SELECT month, gross, net, employees, pay_date FROM payroll_runs ORDER BY month DESC LIMIT 6").reverse() : null,
    joiners: can(user, "employees:read", "team") ? all("SELECT id, name, department, designation, join_date FROM employees WHERE status = 'Active' AND join_date > ? ORDER BY join_date DESC LIMIT 5", addDays(today, -120)) : [],
    away: can(user, "leave:read", "team") ? all("SELECT e.id, e.name, e.department, l.start_date, l.end_date FROM leaves l JOIN employees e ON e.id = l.emp_id WHERE l.status = 'Approved' AND l.end_date >= ? AND l.start_date <= ? ORDER BY l.start_date", today, addDays(today, 14)).filter((l) => people.some((p) => p.id === l.id)).slice(0, 6) : [],
  });
});

// ── Notifications ──
router.get("/notifications", (req, res) => res.json({
  unread: get("SELECT COUNT(*) AS n FROM notifications WHERE emp_id = ? AND read_at IS NULL", req.user.emp_id).n,
  items: all("SELECT id, category, title, body, link, created_at, read_at FROM notifications WHERE emp_id = ? ORDER BY id DESC LIMIT 30", req.user.emp_id),
}));
router.post("/notifications/read", (req, res) => {
  const { id } = parse(z.object({ id: z.number().int().positive().optional() }), req.body);
  update("notifications", { read_at: new Date().toISOString() }, `emp_id = ? AND read_at IS NULL${id ? " AND id = ?" : ""}`, req.user.emp_id, ...(id ? [id] : []));
  res.json({ message: "Done" });
});

// ── Settings ──
const SETTINGS = {
  company_name: text(120), work_hours: text(60), notice_period_days: z.coerce.number({ error: "must be a number" }).int().min(0, "can't be negative").max(180, "is too long"),
  casual_leaves: z.coerce.number({ error: "must be a number" }).min(0, "can't be negative").max(60, "is too many"),
  sick_leaves: z.coerce.number({ error: "must be a number" }).min(0, "can't be negative").max(60, "is too many"),
  earned_leaves: z.coerce.number({ error: "must be a number" }).min(0, "can't be negative").max(60, "is too many"),
  ai_model: text(80),
};
const readSettings = () => Object.fromEntries(all("SELECT key, value FROM settings").filter((s) => s.key in SETTINGS).map((s) => [s.key, s.value]));
router.get("/settings", (req, res) => res.json(readSettings()));
router.put("/settings", allow("settings:write", "org"), (req, res) => {
  const body = parse(z.object(SETTINGS).partial(), req.body);
  const before = readSettings();
  tx(() => {
    for (const [key, value] of Object.entries(body)) run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, String(value));
    // The leave page counts from leave_types, so the two always match.
    for (const [key, name] of [["casual_leaves", "Casual Leave"], ["sick_leaves", "Sick Leave"], ["earned_leaves", "Earned Leave"]]) {
      if (key in body) update("leave_types", { annual_quota: body[key] }, "name = ?", name);
    }
    const changed = Object.keys(body).filter((k) => String(body[k]) !== before[k]);
    if (changed.length) audit(req, "UPDATE", "settings", null, Object.fromEntries(changed.map((k) => [k, before[k]])), Object.fromEntries(changed.map((k) => [k, body[k]])));
  });
  res.json(readSettings());
});

// ── Activity log ──
const auditQuery = z.object({ search: z.string().trim().max(100).optional(), page: z.coerce.number().int().min(1).default(1) });
router.get("/audit", allow("audit:read", "org"), (req, res) => {
  const { search, page } = parse(auditQuery, req.query);
  const term = `%${search || ""}%`;
  const where = "WHERE actor_name LIKE ? OR action LIKE ? OR entity LIKE ? OR entity_id LIKE ?";
  const params = [term, term, term, term];
  res.json({
    total: get(`SELECT COUNT(*) AS n FROM audit_logs ${search ? where : ""}`, ...(search ? params : [])).n, page, size: 50,
    items: all(`SELECT * FROM audit_logs ${search ? where : ""} ORDER BY id DESC LIMIT 50 OFFSET ?`, ...(search ? params : []), (page - 1) * 50),
  });
});
router.get("/audit/export", allow("audit:read", "org"), (req, res) => {
  audit(req, "EXPORT", "audit_log");
  sendCsv(res, `activity-log-${istDate()}.csv`, ["When", "Who", "Roles", "Action", "Item", "ID", "Before", "After", "IP address"],
    all("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 10000").map((a) => [a.at, a.actor_name, a.actor_roles, a.action, a.entity, a.entity_id, a.before_json, a.after_json, a.ip]));
});

// ── Analytics ──
router.get("/analytics", allow("analytics:read", "org"), (req, res) => res.json({ workforce: workforce(), risk: flightRisk() }));

// ── AI assistant: a local Ollama model. The server writes each prompt, using only data this person can see. ──
const TASKS = {
  review: { permission: ["performance:write", "team"], build: (user, id) => {
    const scope = scopeFilter(user, "performance:read", "team", "p.emp_id");
    const r = get(`SELECT p.*, e.designation FROM performance p JOIN employees e ON e.id = p.emp_id WHERE p.id = ? AND ${scope.sql}`, id, ...scope.params);
    return r && `Summarise this performance review in three short, neutral sentences, then suggest two growth areas. Role: ${r.designation}. Rating: ${r.manager_rating} of 5. Feedback: ${r.feedback}. Goals achieved: ${r.goals_achieved || "not recorded"}.`;
  } },
  candidate: { permission: ["recruitment:write", "org"], build: (user, id) => {
    const c = get("SELECT * FROM recruitment WHERE id = ?", id);
    return c && `Write five interview questions for a ${c.role} candidate with ${c.experience} of experience. Notes: ${c.ai_notes || "none"}. Number them and keep each to one sentence.`;
  } },
};
router.post("/ai/:task", rateLimit({ windowMs: 60000, max: 10, key: (req) => req.user.emp_id }), async (req, res) => {
  const task = Object.hasOwn(TASKS, req.params.task) && TASKS[req.params.task];
  if (!task || !can(req.user, ...task.permission)) throw notFound();
  const { id } = parse(z.object({ id: z.number().int().positive() }), req.body);
  const prompt = task.build(req.user, id);
  if (!prompt) throw notFound();
  let reply;
  try {
    reply = await fetch(`${config.ollamaHost}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(90000),
      body: JSON.stringify({ model: get("SELECT value FROM settings WHERE key = 'ai_model'")?.value || "deepseek-r1:8b", stream: false, messages: [{ role: "user", content: prompt }] }),
    });
  } catch {
    throw new HttpError(503, "The AI assistant isn't running. Start Ollama on this computer, then try again.");
  }
  if (!reply.ok) throw new HttpError(503, "The AI model isn't installed or couldn't answer. Check the model name in Settings.");
  const text = (await reply.json()).message?.content?.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  res.json({ text: text || "The model sent back an empty answer. Try again." });
});
