import { Router } from "express";
import { z } from "zod";
import { all, get, insert, tx, update } from "../../db/connection.js";
import { assertReach, scopeFilter } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { istDate } from "../../lib/dates.js";
import { notify } from "../../lib/notify.js";
import { date, id, optionalText, text } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { badRequest, conflict, forbidden, notFound, parse } from "../../middleware/errors.js";
import * as leave from "./service.js";

export const router = Router();
const COLUMNS = "l.id, l.emp_id, e.name AS emp_name, e.department, l.type, l.start_date, l.end_date, l.days, l.reason, l.status, l.applied_on, l.decided_at, l.decision_note, d.name AS decided_by_name";

router.get("/", allow("leave:read"), (req, res) => {
  const scope = scopeFilter(req.user, "leave:read", req.query.view, "l.emp_id");
  res.json(all(`SELECT ${COLUMNS} FROM leaves l JOIN employees e ON e.id = l.emp_id LEFT JOIN employees d ON d.id = l.decided_by WHERE ${scope.sql} ORDER BY l.start_date DESC, l.id DESC`, ...scope.params));
});

router.get("/balances", allow("leave:read"), (req, res) => res.json(leave.balances(req.user.emp_id, istDate().slice(0, 4))));

// Names only, no reason or leave type, so anyone can see who is away.
router.get("/out", allow("leave:read"), (req, res) => {
  const today = istDate();
  res.json(all(`
    SELECT e.id, e.name, e.department, l.end_date FROM leaves l JOIN employees e ON e.id = l.emp_id
    WHERE l.status = 'Approved' AND e.status = 'Active' AND ? BETWEEN l.start_date AND l.end_date ORDER BY e.name`, today));
});

const request = z.object({ type: text(60), start_date: date, end_date: date, reason: text(500) });
router.post("/", allow("leave:apply"), (req, res) => {
  const body = parse(request, req.body);
  const { user } = req;
  const created = tx(() => {
    const days = leave.checkRequest(user.emp_id, body);
    const leaveId = insert("leaves", { ...body, emp_id: user.emp_id, emp_name: user.name, days, status: "Pending", applied_on: istDate() });
    audit(req, "CREATE", "leave", leaveId, null, { ...body, days });
    notify(user.reports_to, "Approvals", "Leave request", `${user.name} asked for ${days} ${days === 1 ? "day" : "days"} of ${body.type.toLowerCase()}.`, "/admin/leave");
    return get("SELECT * FROM leaves WHERE id = ?", leaveId);
  });
  res.status(201).json(created);
});

router.put("/:id/status", allow("leave:approve", "team"), (req, res) => {
  const leaveId = parse(z.object({ id }), req.params).id;
  const { status, note } = parse(z.object({ status: z.enum(["Approved", "Rejected"]), note: optionalText(300) }), req.body);
  const row = get("SELECT * FROM leaves WHERE id = ?", leaveId);
  if (!row) throw notFound("Leave request not found");
  assertReach(req.user, "leave:approve", row.emp_id);
  if (row.emp_id === req.user.emp_id) throw forbidden("Someone else has to approve your own leave");
  if (row.status !== "Pending") throw conflict(`This request was already ${row.status.toLowerCase()}`);
  tx(() => {
    update("leaves", { status, decision_note: note, decided_by: req.user.emp_id, decided_at: new Date().toISOString() }, "id = ?", leaveId);
    audit(req, status === "Approved" ? "APPROVE" : "REJECT", "leave", leaveId, { status: row.status }, { status, note });
    notify(row.emp_id, "Leave", `Leave ${status.toLowerCase()}`, `${req.user.name} ${status.toLowerCase()} your ${row.type.toLowerCase()} from ${row.start_date} to ${row.end_date}.`, "/employee/leave");
  });
  res.json(get("SELECT * FROM leaves WHERE id = ?", leaveId));
});

router.put("/:id/cancel", allow("leave:apply"), (req, res) => {
  const leaveId = parse(z.object({ id }), req.params).id;
  const row = get("SELECT * FROM leaves WHERE id = ? AND emp_id = ?", leaveId, req.user.emp_id);
  if (!row) throw notFound("Leave request not found");
  if (!["Pending", "Approved"].includes(row.status)) throw conflict(`This request was already ${row.status.toLowerCase()}`);
  if (row.start_date <= istDate() && row.status === "Approved") throw badRequest("This leave has already started, so ask HR to change it");
  tx(() => {
    update("leaves", { status: "Cancelled" }, "id = ?", leaveId);
    audit(req, "CANCEL", "leave", leaveId, { status: row.status }, { status: "Cancelled" });
    notify(req.user.reports_to, "Leave", "Leave cancelled", `${req.user.name} cancelled ${row.type.toLowerCase()} from ${row.start_date}.`, "/admin/leave");
  });
  res.json({ message: "Leave cancelled" });
});
