// Announcements, kudos, HR tickets, holidays, shifts and wellbeing.
import { Router } from "express";
import { z } from "zod";
import { all, get, insert, run, tx, update } from "../../db/connection.js";
import { scopeFilter } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { addDays, istDate, weekday } from "../../lib/dates.js";
import { notify } from "../../lib/notify.js";
import { date, id, text } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { badRequest, conflict, notFound, parse } from "../../middleware/errors.js";
import { wellbeingSignals } from "../platform/analytics.js";

export const router = Router();
const rowId = (req) => parse(z.object({ id }), req.params).id;

router.get("/announcements", (req, res) => res.json(all("SELECT * FROM announcements ORDER BY pinned DESC, created_at DESC, id DESC")));
router.post("/announcements", allow("announcements:write", "org"), (req, res) => {
  const body = parse(z.object({ title: text(150), content: text(3000), category: text(60), pinned: z.coerce.boolean().default(false) }), req.body);
  const n = tx(() => {
    const created = insert("announcements", { ...body, pinned: body.pinned ? 1 : 0, author: req.user.name, audience: "All Employees", created_at: istDate() });
    audit(req, "CREATE", "announcement", created, null, { title: body.title });
    for (const e of all("SELECT id FROM employees WHERE status = 'Active' AND id <> ?", req.user.emp_id)) notify(e.id, "Company", body.title, body.content.slice(0, 120), "/employee/announcements");
    return created;
  });
  res.status(201).json(get("SELECT * FROM announcements WHERE id = ?", n));
});
router.delete("/announcements/:id", allow("announcements:write", "org"), (req, res) => {
  const row = get("SELECT * FROM announcements WHERE id = ?", rowId(req));
  if (!row) throw notFound("Announcement not found");
  tx(() => {
    run("DELETE FROM announcements WHERE id = ?", row.id);
    audit(req, "DELETE", "announcement", row.id, { title: row.title });
  });
  res.json({ message: "Deleted" });
});

const KUDOS = `SELECT k.id, k.sender_id, s.name AS sender_name, k.recipient_id, r.name AS recipient_name, r.department AS recipient_department, k.badge_type, k.message, k.created_at,
  k.likes + (SELECT COUNT(*) FROM kudos_likes l WHERE l.kudos_id = k.id) AS likes, EXISTS (SELECT 1 FROM kudos_likes l WHERE l.kudos_id = k.id AND l.emp_id = ?) AS liked
  FROM kudos k JOIN employees s ON s.id = k.sender_id JOIN employees r ON r.id = k.recipient_id`;
router.get("/kudos", (req, res) => res.json(all(`${KUDOS} ORDER BY k.created_at DESC, k.id DESC LIMIT 100`, req.user.emp_id)));
router.post("/kudos", (req, res) => {
  const body = parse(z.object({ recipient_id: text(20), badge_type: text(40), message: text(500) }), req.body);
  if (body.recipient_id === req.user.emp_id) throw badRequest("Kudos are for someone else", { recipient_id: "can't be you" });
  const to = get("SELECT name FROM employees WHERE id = ? AND status = 'Active'", body.recipient_id);
  if (!to) throw badRequest("Pick a colleague from the list", { recipient_id: "isn't available" });
  const n = tx(() => {
    const created = insert("kudos", { ...body, sender_id: req.user.emp_id, sender_name: req.user.name, recipient_name: to.name, likes: 0, created_at: istDate() });
    audit(req, "CREATE", "kudos", created, null, { to: body.recipient_id });
    notify(body.recipient_id, "Social", `${req.user.name} sent you kudos`, body.message.slice(0, 120), "/employee/kudos");
    return created;
  });
  res.status(201).json(get(`${KUDOS} WHERE k.id = ?`, req.user.emp_id, n));
});
router.post("/kudos/:id/like", (req, res) => {
  if (!get("SELECT 1 AS x FROM kudos WHERE id = ?", rowId(req))) throw notFound("Not found");
  const removed = run("DELETE FROM kudos_likes WHERE kudos_id = ? AND emp_id = ?", rowId(req), req.user.emp_id).changes;
  if (!removed) insert("kudos_likes", { kudos_id: rowId(req), emp_id: req.user.emp_id });
  res.json(get(`${KUDOS} WHERE k.id = ?`, req.user.emp_id, rowId(req)));
});

// ── HR tickets ──
router.get("/hr-requests", allow("helpdesk:read"), (req, res) => {
  const scope = scopeFilter(req.user, "helpdesk:read", req.query.view, "t.emp_id");
  // IT admins only handle IT tickets, not payroll questions or grievances.
  const itOnly = req.query.view === "team" && req.user.roles.includes("it_admin") && !req.user.roles.some((r) => ["super_admin", "hr_admin"].includes(r));
  res.json(all(`SELECT t.*, e.name AS emp_name, e.department FROM hr_requests t JOIN employees e ON e.id = t.emp_id WHERE ${scope.sql} ${itOnly ? "AND t.category LIKE 'IT%'" : ""}
    ORDER BY t.status = 'Resolved', t.id DESC`, ...scope.params));
});
router.post("/hr-requests", allow("helpdesk:read"), (req, res) => {
  const body = parse(z.object({ category: text(60), subject: text(150), description: text(2000), priority: z.enum(["Low", "Medium", "High"]).default("Medium") }), req.body);
  const n = tx(() => {
    const created = insert("hr_requests", { ...body, emp_id: req.user.emp_id, emp_name: req.user.name, status: "Open", created_at: istDate() });
    audit(req, "CREATE", "ticket", created, null, { category: body.category });
    return created;
  });
  res.status(201).json(get("SELECT * FROM hr_requests WHERE id = ?", n));
});
router.put("/hr-requests/:id/status", allow("helpdesk:manage", "org"), (req, res) => {
  const { status } = parse(z.object({ status: z.enum(["Open", "In Progress", "Resolved"]) }), req.body);
  const row = get("SELECT * FROM hr_requests WHERE id = ?", rowId(req));
  const itOnly = !req.user.roles.some((r) => ["super_admin", "hr_admin"].includes(r));
  if (!row || (itOnly && !row.category.startsWith("IT"))) throw notFound("Ticket not found");
  tx(() => {
    update("hr_requests", { status }, "id = ?", row.id);
    audit(req, "UPDATE", "ticket", row.id, { status: row.status }, { status });
    if (status !== row.status) notify(row.emp_id, "Support", `Ticket ${status.toLowerCase()}`, row.subject, "/employee/hr-requests");
  });
  res.json({ ...row, status });
});

// ── Holidays ──
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
router.get("/holidays", (req, res) => res.json(all("SELECT * FROM holidays ORDER BY date").map((h) => ({ ...h, day: DAYS[weekday(h.date)] }))));
router.post("/holidays", allow("settings:write", "org"), (req, res) => {
  const body = parse(z.object({ name: text(80), date, optional: z.boolean().default(false) }), req.body);
  if (get("SELECT 1 AS x FROM holidays WHERE date = ?", body.date)) throw conflict("There is already a holiday on that date");
  // Payslips for a finished month were worked out with the holidays known then.
  if (get("SELECT 1 AS x FROM payroll_runs WHERE month = ?", body.date.slice(0, 7))) throw badRequest("Payroll for that month is finished, so its holidays can't change", { date: "is in a finished month" });
  tx(() => {
    const n = insert("holidays", { name: body.name, date: body.date, day: DAYS[weekday(body.date)], type: body.optional ? "Optional Holiday" : "Public Holiday", optional: body.optional ? 1 : 0 });
    audit(req, "CREATE", "holiday", n, null, body);
  });
  res.status(201).json(body);
});
router.delete("/holidays/:id", allow("settings:write", "org"), (req, res) => {
  const row = get("SELECT * FROM holidays WHERE id = ?", rowId(req));
  if (!row) throw notFound("Holiday not found");
  if (row.date <= istDate()) throw badRequest("Past holidays stay on record");
  tx(() => {
    run("DELETE FROM holidays WHERE id = ?", row.id);
    audit(req, "DELETE", "holiday", row.id, { name: row.name, date: row.date });
  });
  res.json({ message: "Removed" });
});

// ── Shifts ──
router.get("/shifts", (req, res) => res.json(all("SELECT * FROM shifts ORDER BY id")));
router.get("/shifts/roster", (req, res) => {
  const start = addDays(istDate(), -weekday(istDate())); // this week and next, from Sunday
  const wide = req.query.view === "team" && req.user.permissions["shifts:write"] === "org";
  res.json(all(`SELECT a.date, a.shift_id, s.name AS shift, s.start_time, s.end_time, e.id AS emp_id, e.name AS emp_name FROM shift_assignments a
    JOIN shifts s ON s.id = a.shift_id JOIN employees e ON e.id = a.emp_id WHERE a.date BETWEEN ? AND ? AND (${wide ? "1 = 1" : "a.emp_id = ?"}) ORDER BY a.date`, start, addDays(start, 13), ...(wide ? [] : [req.user.emp_id])));
});
router.post("/shifts", allow("shifts:write", "org"), (req, res) => {
  const time = z.string({ error: "is required" }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be a time");
  const body = parse(z.object({ name: text(60), start_time: time, end_time: time, grace_mins: z.coerce.number({ error: "must be a number" }).int().min(0, "can't be negative").max(120, "is too long"), type: text(40) }), req.body);
  if (body.start_time === body.end_time) throw badRequest("The shift has to end at a different time from when it starts", { end_time: "is the same as the start" });
  tx(() => audit(req, "CREATE", "shift", insert("shifts", body), null, body));
  res.status(201).json(body);
});

// ── Wellbeing: private to each person. Managers and HR can't read these. ──
router.get("/wellness", (req, res) => res.json({
  moods: all("SELECT mood, at FROM mood_checkins WHERE emp_id = ? ORDER BY id DESC LIMIT 14", req.user.emp_id).reverse(),
  signals: wellbeingSignals(req.user.emp_id),
}));
router.post("/wellness/mood", (req, res) => {
  const { mood } = parse(z.object({ mood: z.coerce.number().int().min(1).max(5) }), req.body);
  const today = istDate();
  const last = get("SELECT id, at FROM mood_checkins WHERE emp_id = ? ORDER BY id DESC LIMIT 1", req.user.emp_id);
  if (last && istDate(new Date(last.at)) === today) update("mood_checkins", { mood }, "id = ?", last.id);
  else insert("mood_checkins", { emp_id: req.user.emp_id, mood, at: new Date().toISOString() });
  res.status(201).json({ mood });
});
// Not audited and stored without a name or exact time, because it's anonymous.
router.post("/wellness/suggestion", (req, res) => {
  const { body } = parse(z.object({ body: text(1000) }), req.body);
  insert("suggestions", { body, at: istDate() });
  res.status(201).json({ message: "Sent without your name" });
});
router.get("/wellness/suggestions", allow("announcements:write", "org"), (req, res) => res.json(all("SELECT id, body, at FROM suggestions ORDER BY id DESC LIMIT 100")));
