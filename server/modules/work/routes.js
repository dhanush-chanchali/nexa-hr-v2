// Timesheets, expenses and travel: things people submit and a manager decides.
import { Router } from "express";
import { z } from "zod";
import { all, get, insert, tx, update } from "../../db/connection.js";
import { assertReach, scopeFilter } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { addDays, istDate, weekday } from "../../lib/dates.js";
import { notify } from "../../lib/notify.js";
import { amount, date, id, optionalText, text } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { badRequest, conflict, forbidden, notFound, parse } from "../../middleware/errors.js";

export const router = Router();

// One approve/reject rule for everything here: right permission, right team, never your own, only once.
function decide(req, { table, permission, label, link }) {
  const rowId = parse(z.object({ id }), req.params).id;
  const { status } = parse(z.object({ status: z.enum(["Approved", "Rejected"]) }), req.body);
  const row = get(`SELECT * FROM ${table} WHERE id = ?`, rowId);
  if (!row) throw notFound(`${label} not found`);
  assertReach(req.user, permission, row.emp_id);
  if (row.emp_id === req.user.emp_id) throw forbidden("Someone else has to approve your own request");
  if (!["Pending", "Submitted"].includes(row.status)) throw conflict(`This was already ${row.status.toLowerCase()}`);
  tx(() => {
    update(table, table === "timesheets" ? { status } : { status, decided_by: req.user.emp_id, decided_at: new Date().toISOString() }, "id = ?", rowId);
    audit(req, status === "Approved" ? "APPROVE" : "REJECT", table, rowId, { status: row.status }, { status });
    notify(row.emp_id, "Approvals", `${label} ${status.toLowerCase()}`, `${req.user.name} ${status.toLowerCase()} it.`, link);
  });
  return get(`SELECT * FROM ${table} WHERE id = ?`, rowId);
}

const list = (table, permission, order) => (req, res) => {
  const scope = scopeFilter(req.user, permission, req.query.view, "t.emp_id");
  res.json(all(`SELECT t.*, e.name AS emp_name, e.department FROM ${table} t JOIN employees e ON e.id = t.emp_id WHERE ${scope.sql} ORDER BY ${order}`, ...scope.params));
};

// ── Timesheets ──
const hours = z.coerce.number({ error: "must be a number" }).min(0, "can't be negative").max(24, "can't be more than 24 hours").default(0);
router.get("/timesheets", allow("timesheet:read"), list("timesheets", "timesheet:read", "t.week_start DESC, t.id DESC"));
router.post("/timesheets", allow("timesheet:read"), (req, res) => {
  const body = parse(z.object({ week_start: date, project: text(100), task: text(200), monday: hours, tuesday: hours, wednesday: hours, thursday: hours, friday: hours }), req.body);
  body.week_start = addDays(body.week_start, -((weekday(body.week_start) + 6) % 7)); // always the Monday of that week
  if (body.week_start > istDate()) throw badRequest("That week hasn't started yet", { week_start: "is in the future" });
  const total = body.monday + body.tuesday + body.wednesday + body.thursday + body.friday;
  if (!total) throw badRequest("Add hours for at least one day");
  const rowId = tx(() => {
    const n = insert("timesheets", { ...body, emp_id: req.user.emp_id, total_hours: total, status: "Submitted" });
    audit(req, "CREATE", "timesheet", n, null, { week_start: body.week_start, total });
    notify(req.user.reports_to, "Approvals", "Timesheet to review", `${req.user.name} sent ${total} hours for ${body.project}.`, "/admin/timesheets");
    return n;
  });
  res.status(201).json(get("SELECT * FROM timesheets WHERE id = ?", rowId));
});
router.put("/timesheets/:id/status", allow("timesheet:read", "team"), (req, res) => res.json(decide(req, { table: "timesheets", permission: "timesheet:read", label: "Timesheet", link: "/employee/timesheet" })));

// ── Expenses ──
router.get("/expenses", allow("expense:read"), list("expenses", "expense:read", "t.date DESC, t.id DESC"));
router.post("/expenses", allow("expense:read"), (req, res) => {
  const body = parse(z.object({
    title: text(150), category: text(60), amount, date, merchant: optionalText(100), bill_number: optionalText(60),
    payment_mode: optionalText(60), billable: z.boolean().default(false), description: optionalText(500), file_id: optionalText(64),
  }), req.body);
  if (body.date > istDate()) throw badRequest("The expense date can't be in the future", { date: "is in the future" });
  if (body.file_id && !get("SELECT 1 AS x FROM files WHERE id = ? AND emp_id = ?", body.file_id, req.user.emp_id)) throw badRequest("Attach the receipt again");
  const rowId = tx(() => {
    const n = insert("expenses", { ...body, billable: body.billable ? 1 : 0, emp_id: req.user.emp_id, emp_name: req.user.name, status: "Pending" });
    audit(req, "CREATE", "expense", n, null, { title: body.title, amount: body.amount });
    notify(req.user.reports_to, "Approvals", "Expense claim", `${req.user.name} claimed ₹${body.amount.toLocaleString("en-IN")} for ${body.title}.`, "/admin/expenses");
    return n;
  });
  res.status(201).json(get("SELECT * FROM expenses WHERE id = ?", rowId));
});
router.put("/expenses/:id/status", allow("expense:approve", "team"), (req, res) => res.json(decide(req, { table: "expenses", permission: "expense:approve", label: "Expense claim", link: "/employee/expenses" })));

// ── Travel ──
router.get("/travel", allow("travel:read"), list("travel_requests", "travel:read", "t.departure_date DESC, t.id DESC"));
router.post("/travel", allow("travel:read"), (req, res) => {
  const body = parse(z.object({ destination: text(120), purpose: text(300), departure_date: date, return_date: date, estimated_cost: amount }), req.body);
  if (body.departure_date < istDate()) throw badRequest("The trip has to start today or later", { departure_date: "is in the past" });
  if (body.return_date < body.departure_date) throw badRequest("The return can't be before you leave", { return_date: "is before the departure" });
  const rowId = tx(() => {
    const n = insert("travel_requests", { ...body, emp_id: req.user.emp_id, emp_name: req.user.name, status: "Pending", created_at: istDate() });
    audit(req, "CREATE", "travel", n, null, body);
    notify(req.user.reports_to, "Approvals", "Travel request", `${req.user.name} wants to travel to ${body.destination}.`, "/admin/travel");
    return n;
  });
  res.status(201).json(get("SELECT * FROM travel_requests WHERE id = ?", rowId));
});
router.put("/travel/:id/status", allow("travel:approve", "team"), (req, res) => res.json(decide(req, { table: "travel_requests", permission: "travel:approve", label: "Travel request", link: "/employee/travel" })));
