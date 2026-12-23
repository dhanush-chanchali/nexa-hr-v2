import { Router } from "express";
import { all, get, tx } from "../../db/connection.js";
import { assertReach } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { addMonths, istDate } from "../../lib/dates.js";
import { mask, sendCsv } from "../../lib/format.js";
import { notify } from "../../lib/notify.js";
import { month as monthSchema } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { badRequest, conflict, notFound, parse } from "../../middleware/errors.js";
import * as payroll from "./service.js";

export const router = Router();
const SLIP = `
  SELECT p.*, e.name, r.pay_date, pr.bank_name, pr.bank_account, pr.pan, pr.uan FROM payslips p JOIN payroll_runs r ON r.id = p.run_id
  JOIN employees e ON e.id = p.emp_id LEFT JOIN employee_private pr ON pr.emp_id = p.emp_id`;

const present = (row) => {
  const slip = payroll.readSlip(row);
  for (const key of ["bank_account", "pan", "uan"]) slip[key] = mask(slip[key]);
  return slip;
};

router.get("/payslips", allow("salary:read"), (req, res) => {
  res.json(all(`${SLIP} WHERE p.emp_id = ? ORDER BY p.month DESC`, req.user.emp_id).map(present));
});
router.get("/payslips/:number", (req, res) => {
  const row = get(`${SLIP} WHERE p.number = ?`, req.params.number);
  if (!row) throw notFound("Payslip not found");
  assertReach(req.user, "salary:read", row.emp_id);
  res.json(present(row));
});

router.get("/runs", allow("payroll:read", "org"), (req, res) => {
  const runs = all("SELECT month, status, employees, gross, deductions, net, pay_date, run_at FROM payroll_runs ORDER BY month DESC");
  const next = runs[0] ? addMonths(runs[0].month, 1) : istDate().slice(0, 7);
  res.json({ runs, next: next <= istDate().slice(0, 7) ? next : null });
});

router.get("/runs/:month", allow("payroll:read", "org"), (req, res) => {
  const month = parse(monthSchema, req.params.month);
  const run = get("SELECT * FROM payroll_runs WHERE month = ?", month);
  if (!run) {
    if (month > istDate().slice(0, 7)) throw badRequest("That month hasn't started yet");
    return res.json(payroll.previewRun(month));
  }
  const slips = all(`${SLIP} WHERE p.month = ? ORDER BY e.id`, month).map(present);
  const lost = slips.reduce((s, p) => s + p.monthly_gross - p.gross, 0);
  res.json({ month, status: run.status, pay_date: run.pay_date, skipped: [], slips, totals: { employees: run.employees, gross: run.gross, deductions: run.deductions, net: run.net, unpaid: lost } });
});

router.post("/runs/:month", allow("payroll:run", "org"), (req, res) => {
  const month = parse(monthSchema, req.params.month);
  if (month > istDate().slice(0, 7)) throw badRequest("That month hasn't started yet");
  if (get("SELECT 1 AS x FROM payroll_runs WHERE month = ?", month)) throw conflict("This month has already been finalised");
  const last = get("SELECT MAX(month) AS m FROM payroll_runs").m;
  if (last && month !== addMonths(last, 1)) throw badRequest(`Finalise ${addMonths(last, 1)} first`);
  const run = tx(() => {
    const done = payroll.finaliseRun(month, req.user.emp_id);
    audit(req, "PAYROLL_FINALISED", "payroll_run", month, null, done.totals);
    for (const s of done.slips) notify(s.emp_id, "Pay", "Payslip ready", `Your payslip for ${month} is ready.`, "/employee/payslips");
    return done;
  });
  res.status(201).json({ month, totals: run.totals });
});

router.get("/runs/:month/export", allow("payroll:read", "org"), (req, res) => {
  const month = parse(monthSchema, req.params.month);
  const rows = all(`${SLIP} WHERE p.month = ? ORDER BY e.id`, month).map(present);
  if (!rows.length) throw notFound("Finalise this month before exporting it");
  audit(req, "EXPORT", "payroll_run", month, null, { rows: rows.length });
  const codes = [...rows[0].earnings, ...rows[0].deductions];
  sendCsv(res, `payroll-register-${month}.csv`,
    ["Payslip", "Employee ID", "Name", "Department", "Designation", "Unpaid days", ...codes.map((c) => c.label), "Gross", "Total deductions", "Take-home"],
    rows.map((r) => [r.number, r.emp_id, r.name, r.department, r.designation, r.lop_days, ...[...r.earnings, ...r.deductions].map((c) => c.amount), r.gross, r.totalDeductions, r.net]));
});

// The current salary worked out as a full month, plus this tax year's totals.
router.get("/salary", allow("salary:read"), (req, res) => {
  const empId = req.user.emp_id;
  const slips = all(`${SLIP} WHERE p.emp_id = ? ORDER BY p.month DESC LIMIT 12`, empId).map(present);
  res.json({
    monthly: get("SELECT salary FROM employees WHERE id = ?", empId).salary,
    latest: slips[0] || null,
    history: slips.map(({ month, gross, net }) => ({ month, gross, net })).reverse(),
    revisions: all("SELECT monthly_gross, effective_from, reason FROM salary_history WHERE emp_id = ? ORDER BY effective_from DESC", empId),
  });
});
