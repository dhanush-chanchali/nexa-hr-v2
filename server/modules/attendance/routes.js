import { Router } from "express";
import { z } from "zod";
import { all, tx } from "../../db/connection.js";
import { assertReach, scopeFilter } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { istDate } from "../../lib/dates.js";
import { month } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { parse } from "../../middleware/errors.js";
import * as attendance from "./service.js";

export const router = Router();
router.use(allow("attendance:read"));

// People always punch for themselves: the employee comes from the session, never the request.
router.get("/summary", (req, res) => res.json(attendance.summary(req.user.emp_id)));
router.post("/punch-in", (req, res) => {
  const result = tx(() => {
    const r = attendance.punchIn(req.user.emp_id);
    audit(req, "PUNCH_IN", "attendance", r.open.id);
    return r;
  });
  res.status(201).json(result);
});
router.post("/punch-out", (req, res) => {
  res.json(tx(() => {
    const r = attendance.punchOut(req.user.emp_id);
    audit(req, "PUNCH_OUT", "attendance", null, null, { date: r.today.date });
    return r;
  }));
});

router.get("/month", (req, res) => {
  const query = parse(z.object({ month: month.default(istDate().slice(0, 7)), emp_id: z.string().max(20).optional() }), req.query);
  const empId = query.emp_id || req.user.emp_id;
  assertReach(req.user, "attendance:read", empId);
  res.json(attendance.monthView(empId, query.month));
});

router.get("/today", allow("attendance:read", "team"), (req, res) => {
  const scope = scopeFilter(req.user, "attendance:read", "team", "id");
  const people = all(`SELECT id, name, department, designation FROM employees WHERE status = 'Active' AND ${scope.sql} ORDER BY name`, ...scope.params);
  const board = attendance.todayBoard(people.map((p) => p.id));
  res.json(people.map((p, i) => ({ ...p, ...board[i] })));
});
