import { all, get, insert } from "../../db/connection.js";
import { computePayslip, fiscalYearStart, monthsLeftInYear } from "../../engines/payrollEngine.js";
import { addMonths, daysInMonth, monthEnd } from "../../lib/dates.js";
import { unpaidDays } from "../attendance/service.js";

// The salary in force at the end of the month. A raise part-way through a month is
// paid for the whole month; day-wise splits and arrears come in Phase 4.
const salaryFor = (empId, month) => get(`
  SELECT monthly_gross FROM salary_history WHERE emp_id = ? AND effective_from <= ? ORDER BY effective_from DESC, id DESC LIMIT 1`, empId, monthEnd(month))?.monthly_gross || 0;

export function previewRun(month, now = new Date()) {
  const people = all(`
    SELECT e.id, e.name, e.department, e.designation, e.location, e.gender, l.state FROM employees e LEFT JOIN locations l ON l.name = e.location
    WHERE e.employment_type <> 'Contract' AND COALESCE(e.join_date, '') <= ? AND (e.exit_date IS NULL OR e.exit_date >= ?) ORDER BY e.id`, monthEnd(month), `${month}-01`);
  const slips = [];
  const skipped = [];
  for (const e of people) {
    const monthlyGross = salaryFor(e.id, month);
    if (!monthlyGross) {
      skipped.push({ emp_id: e.id, name: e.name, reason: "No salary set" });
      continue;
    }
    const soFar = get("SELECT COALESCE(SUM(gross), 0) AS gross, COALESCE(SUM(json_extract(deductions_json, '$[2].amount')), 0) AS tax FROM payslips WHERE emp_id = ? AND month >= ? AND month < ?", e.id, fiscalYearStart(month), month);
    const m = Number(month.slice(5, 7));
    const lop = unpaidDays(e.id, month, now);
    const pay = computePayslip({
      monthlyGross, daysInMonth: daysInMonth(month), unpaidDays: lop, state: e.state, gender: e.gender, month: m,
      paidSoFar: soFar.gross, taxSoFar: soFar.tax, monthsLeft: monthsLeftInYear(m),
    });
    slips.push({ emp_id: e.id, name: e.name, department: e.department, designation: e.designation, location: e.location, month, days_in_month: daysInMonth(month), lop_days: lop, monthly_gross: monthlyGross, ...pay });
  }
  return { month, status: "Ready", pay_date: `${addMonths(month, 1)}-01`, slips, skipped, totals: totals(slips) };
}

const totals = (slips) => ({
  employees: slips.length,
  gross: slips.reduce((s, p) => s + p.gross, 0),
  deductions: slips.reduce((s, p) => s + p.totalDeductions, 0),
  net: slips.reduce((s, p) => s + p.net, 0),
});

// Saves the month for good. Database triggers stop its payslips changing afterwards.
export function finaliseRun(month, runBy, now = new Date()) {
  const run = previewRun(month, now);
  const runId = insert("payroll_runs", { month, status: "Finalised", ...run.totals, pay_date: run.pay_date, run_by: runBy, run_at: now.toISOString() });
  for (const s of run.slips) {
    insert("payslips", {
      number: `PS-${month}-${s.emp_id.slice(4)}`, run_id: runId, emp_id: s.emp_id, month, department: s.department, designation: s.designation, location: s.location,
      days_in_month: s.days_in_month, lop_days: s.lop_days, monthly_gross: s.monthly_gross, earnings_json: JSON.stringify(s.earnings),
      deductions_json: JSON.stringify(s.deductions), employer_json: JSON.stringify(s.employer), gross: s.gross, deductions: s.totalDeductions, net: s.net,
    });
  }
  return run;
}

export function readSlip(row) {
  const { earnings_json, deductions_json, employer_json, deductions, ...rest } = row;
  return { ...rest, earnings: JSON.parse(earnings_json), deductions: JSON.parse(deductions_json), employer: JSON.parse(employer_json), totalDeductions: deductions };
}
