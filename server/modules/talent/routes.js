// Hiring, onboarding, reviews, goals, learning and exits.
import { Router } from "express";
import { z } from "zod";
import { all, get, insert, run, tx, update } from "../../db/connection.js";
import { assertReach, can, scopeFilter } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { addDays, istDate } from "../../lib/dates.js";
import { notify } from "../../lib/notify.js";
import { date, email, id, optionalText, text } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { badRequest, conflict, notFound, parse } from "../../middleware/errors.js";

export const router = Router();
const rowId = (req) => parse(z.object({ id }), req.params).id;
const percent = z.coerce.number({ error: "must be a number" }).int().min(0, "can't be below 0").max(100, "can't be above 100");

// ── Hiring ──
const STAGES = ["Applied", "Screening", "Interview", "Offer", "Hired", "Rejected"];
router.get("/recruitment", allow("recruitment:read", "org"), (req, res) => res.json(all("SELECT id, name, role, department, experience, email, phone, stage, ai_notes AS notes, applied_date FROM recruitment ORDER BY applied_date DESC, id DESC")));
router.post("/recruitment", allow("recruitment:write", "org"), (req, res) => {
  const { notes, ...body } = parse(z.object({ name: text(100), role: text(100), department: text(60), experience: text(40), email, phone: optionalText(30), notes: optionalText(500) }), req.body);
  if (get("SELECT 1 AS x FROM recruitment WHERE email = ? COLLATE NOCASE AND role = ?", body.email, body.role)) throw conflict("This person has already applied for that role");
  const n = tx(() => {
    const created = insert("recruitment", { ...body, ai_notes: notes, stage: "Applied", status: "Active", resume_score: null, applied_date: istDate() });
    audit(req, "CREATE", "candidate", created, null, { name: body.name, role: body.role });
    return created;
  });
  res.status(201).json({ id: n });
});
router.put("/recruitment/:id/stage", allow("recruitment:write", "org"), (req, res) => {
  const { stage } = parse(z.object({ stage: z.enum(STAGES) }), req.body);
  const before = get("SELECT stage FROM recruitment WHERE id = ?", rowId(req));
  if (!before) throw notFound("Candidate not found");
  tx(() => {
    update("recruitment", { stage, status: stage === "Hired" || stage === "Rejected" ? stage : "Active" }, "id = ?", rowId(req));
    audit(req, "UPDATE", "candidate", rowId(req), before, { stage });
  });
  res.json({ stage });
});

// ── Onboarding ──
router.get("/onboarding", (req, res) => {
  const wide = req.query.view === "team" && can(req.user, "onboarding:manage", "org");
  const where = wide ? ["e.status = 'Active'"] : ["t.emp_id = ?"];
  res.json(all(`SELECT t.id, t.emp_id, t.title, t.owner, t.due_date, t.done_at, e.name AS emp_name, e.designation, e.department, e.join_date
    FROM onboarding_tasks t JOIN employees e ON e.id = t.emp_id WHERE ${where} ORDER BY e.join_date DESC, t.due_date, t.id`, ...(wide ? [] : [req.user.emp_id])));
});
router.put("/onboarding/:id", (req, res) => {
  const { done } = parse(z.object({ done: z.boolean() }), req.body);
  const task = get("SELECT * FROM onboarding_tasks WHERE id = ?", rowId(req));
  const manager = can(req.user, "onboarding:manage", "org");
  if (!task || (!manager && task.emp_id !== req.user.emp_id)) throw notFound("Task not found");
  if (!manager && task.owner !== "New hire") throw badRequest(`${task.owner} has to tick this one off`);
  tx(() => {
    update("onboarding_tasks", { done_at: done ? new Date().toISOString() : null, done_by: done ? req.user.emp_id : null }, "id = ?", task.id);
    audit(req, "UPDATE", "onboarding_task", task.id, { done: !!task.done_at }, { done });
  });
  res.json({ done });
});

// ── Reviews ──
router.get("/performance", allow("performance:read"), (req, res) => {
  const scope = scopeFilter(req.user, "performance:read", req.query.view, "p.emp_id");
  res.json(all(`SELECT p.*, e.name AS emp_name, e.designation, e.department FROM performance p JOIN employees e ON e.id = p.emp_id WHERE ${scope.sql} ORDER BY p.id DESC`, ...scope.params));
});
router.post("/performance", allow("performance:write", "team"), (req, res) => {
  const rating = z.coerce.number({ error: "must be a number" }).min(1, "must be from 1 to 5").max(5, "must be from 1 to 5");
  const body = parse(z.object({ emp_id: text(20), cycle: text(60), manager_rating: rating, feedback: text(2000), goals_achieved: optionalText(1000), strengths: optionalText(500) }), req.body);
  assertReach(req.user, "performance:write", body.emp_id);
  if (body.emp_id === req.user.emp_id) throw badRequest("You can't review yourself here");
  if (get("SELECT 1 AS x FROM performance WHERE emp_id = ? AND cycle = ?", body.emp_id, body.cycle)) throw conflict("There is already a review for that cycle");
  const n = tx(() => {
    const created = insert("performance", { ...body, self_rating: null, status: "Completed" });
    audit(req, "CREATE", "review", created, null, { emp_id: body.emp_id, cycle: body.cycle });
    notify(body.emp_id, "Growth", "Your review is ready", `${req.user.name} finished your ${body.cycle} review.`, "/employee/performance");
    return created;
  });
  res.status(201).json({ id: n });
});

// ── Goals ──
router.get("/goals", allow("goals:read"), (req, res) => {
  const scope = scopeFilter(req.user, "goals:read", req.query.view, "g.emp_id");
  res.json(all(`SELECT g.*, e.name AS emp_name, e.department FROM goals g JOIN employees e ON e.id = g.emp_id WHERE ${scope.sql} ORDER BY g.progress >= 100, g.target_date`, ...scope.params));
});
router.post("/goals", allow("goals:read"), (req, res) => {
  const body = parse(z.object({ title: text(200), category: text(60), target_date: date, key_results: optionalText(1000) }), req.body);
  const n = tx(() => {
    const created = insert("goals", { ...body, emp_id: req.user.emp_id, progress: 0, status: "In Progress" });
    audit(req, "CREATE", "goal", created, null, { title: body.title });
    return created;
  });
  res.status(201).json(get("SELECT * FROM goals WHERE id = ?", n));
});
router.put("/goals/:id/progress", allow("goals:read"), (req, res) => {
  const { progress } = parse(z.object({ progress: percent }), req.body);
  const goal = get("SELECT * FROM goals WHERE id = ? AND emp_id = ?", rowId(req), req.user.emp_id);
  if (!goal) throw notFound("Goal not found");
  tx(() => {
    update("goals", { progress, status: progress >= 100 ? "Completed" : "In Progress" }, "id = ?", goal.id);
    audit(req, "UPDATE", "goal", goal.id, { progress: goal.progress }, { progress });
  });
  res.json(get("SELECT * FROM goals WHERE id = ?", goal.id));
});

// ── Learning ──
router.get("/trainings", (req, res) => res.json(all(`
  SELECT t.id, t.title, t.category, t.duration, t.instructor, t.modules, n.progress, n.due_date, n.completed_at, n.certificate_no,
    (SELECT COUNT(*) FROM enrollments x WHERE x.training_id = t.id) AS enrolled, (SELECT COUNT(*) FROM enrollments x WHERE x.training_id = t.id AND x.completed_at IS NOT NULL) AS completed
  FROM trainings t LEFT JOIN enrollments n ON n.training_id = t.id AND n.emp_id = ? ORDER BY n.completed_at IS NOT NULL, n.due_date IS NULL, n.due_date, t.id`, req.user.emp_id)));
router.post("/trainings", allow("learning:write", "org"), (req, res) => {
  const body = parse(z.object({ title: text(150), category: text(60), duration: text(30), instructor: text(100), modules: z.coerce.number({ error: "must be a number" }).int().min(1, "must be at least 1").max(50, "is too many") }), req.body);
  const n = tx(() => {
    const created = insert("trainings", { ...body, rating: null, status: "Open", progress: 0 });
    audit(req, "CREATE", "course", created, null, { title: body.title });
    return created;
  });
  res.status(201).json({ id: n });
});
// Joins the course the first time, then moves on one module at a time.
router.post("/trainings/:id/advance", (req, res) => {
  const course = get("SELECT * FROM trainings WHERE id = ?", rowId(req));
  if (!course) throw notFound("Course not found");
  const mine = get("SELECT * FROM enrollments WHERE training_id = ? AND emp_id = ?", course.id, req.user.emp_id);
  if (mine?.completed_at) throw conflict("You have already finished this course");
  tx(() => {
    if (!mine) {
      insert("enrollments", { training_id: course.id, emp_id: req.user.emp_id, progress: 0 });
      return audit(req, "ENROL", "course", course.id);
    }
    const done = Math.round((mine.progress / 100) * course.modules) + 1;
    const progress = Math.min(100, Math.round((done / course.modules) * 100));
    const finished = done >= course.modules;
    run("UPDATE enrollments SET progress = ?, completed_at = ?, certificate_no = ? WHERE training_id = ? AND emp_id = ?",
      progress, finished ? new Date().toISOString() : null, finished ? `NX-${course.id}-${req.user.emp_id.slice(4)}-${istDate().replaceAll("-", "")}` : null, course.id, req.user.emp_id);
    audit(req, finished ? "COMPLETE" : "UPDATE", "course", course.id, { progress: mine.progress }, { progress });
  });
  res.json(get("SELECT progress, completed_at, certificate_no FROM enrollments WHERE training_id = ? AND emp_id = ?", course.id, req.user.emp_id));
});

// ── Leaving the company ──
const CLEARANCES = { it: "it_clearance", finance: "finance_clearance", hr: "hr_clearance" };
router.get("/exit", allow("exit:read"), (req, res) => {
  const scope = scopeFilter(req.user, "exit:read", req.query.view, "x.emp_id");
  // Only HR and the person themselves see why they are leaving.
  const reasons = can(req.user, "clearance:hr", "org");
  res.json(all(`SELECT x.*, e.name AS emp_name, e.designation, e.department FROM exit_requests x JOIN employees e ON e.id = x.emp_id WHERE ${scope.sql} ORDER BY x.id DESC`, ...scope.params)
    .map((x) => (reasons || x.emp_id === req.user.emp_id ? x : { ...x, reason: null })));
});
router.post("/exit", allow("exit:read"), (req, res) => {
  const body = parse(z.object({ requested_lwd: date, reason: text(500) }), req.body);
  if (get("SELECT 1 AS x FROM exit_requests WHERE emp_id = ? AND status IN ('Under Review', 'Cleared')", req.user.emp_id)) throw conflict("You already have a resignation in progress");
  const notice = Number(get("SELECT value FROM settings WHERE key = 'notice_period_days'")?.value) || 60;
  if (body.requested_lwd < addDays(istDate(), 1)) throw badRequest("Pick a last day after today", { requested_lwd: "is too early" });
  const n = tx(() => {
    const created = insert("exit_requests", { ...body, emp_id: req.user.emp_id, emp_name: req.user.name, resignation_date: istDate(), notice_period_days: notice, status: "Under Review" });
    audit(req, "CREATE", "exit", created, null, { requested_lwd: body.requested_lwd });
    notify(req.user.reports_to, "People", "Resignation", `${req.user.name} has resigned. Last day requested: ${body.requested_lwd}.`, "/admin/exit");
    return created;
  });
  res.status(201).json(get("SELECT * FROM exit_requests WHERE id = ?", n));
});
router.put("/exit/:id/clearance", (req, res, next) => allow(`clearance:${req.body?.department in CLEARANCES ? req.body.department : "none"}`, "org")(req, res, next), (req, res) => {
  const { department } = parse(z.object({ department: z.enum(["it", "finance", "hr"]) }), req.body);
  const exit = get("SELECT * FROM exit_requests WHERE id = ?", rowId(req));
  if (!exit) throw notFound("Exit request not found");
  if (exit.emp_id === req.user.emp_id) throw badRequest("Someone else has to clear your exit");
  tx(() => {
    update("exit_requests", { [CLEARANCES[department]]: "Approved" }, "id = ?", exit.id);
    const now = get("SELECT * FROM exit_requests WHERE id = ?", exit.id);
    if (Object.values(CLEARANCES).every((c) => now[c] === "Approved")) update("exit_requests", { status: "Cleared" }, "id = ?", exit.id);
    audit(req, "CLEARANCE", "exit", exit.id, null, { department });
  });
  res.json(get("SELECT * FROM exit_requests WHERE id = ?", exit.id));
});
