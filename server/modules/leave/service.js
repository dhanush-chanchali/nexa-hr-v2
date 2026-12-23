import { all, get } from "../../db/connection.js";
import { eachDay, isWeekend } from "../../lib/dates.js";
import { badRequest } from "../../middleware/errors.js";
import { holidaysBetween } from "../attendance/service.js";

// Working days in a request. Weekends and company holidays don't use up leave.
export function workingDays(from, to) {
  const holidays = holidaysBetween(from, to);
  return eachDay(from, to).filter((d) => !isWeekend(d) && !holidays.has(d)).length;
}

// Quotas run January to December. Accrual, carry-forward and joining part-way through
// a year are policy rules that come with the leave rule engine in Phase 3.
export function balances(empId, year) {
  const used = all(`
    SELECT type, SUM(CASE WHEN status = 'Approved' THEN days ELSE 0 END) AS used, SUM(CASE WHEN status = 'Pending' THEN days ELSE 0 END) AS pending
    FROM leaves WHERE emp_id = ? AND status IN ('Approved', 'Pending') AND substr(start_date, 1, 4) = ? GROUP BY type`, empId, String(year));
  return all("SELECT name, annual_quota, paid FROM leave_types ORDER BY sort").map((type) => {
    const row = used.find((u) => u.type === type.name);
    const taken = row?.used || 0;
    const pending = row?.pending || 0;
    return { type: type.name, quota: type.annual_quota, paid: !!type.paid, used: taken, pending, left: type.annual_quota === null ? null : Math.max(0, type.annual_quota - taken - pending) };
  });
}

export function checkRequest(empId, { type, start_date, end_date }) {
  if (end_date < start_date) throw badRequest("The last day can't be before the first day", { end_date: "is before the first day" });
  if (start_date.slice(0, 4) !== end_date.slice(0, 4)) throw badRequest("Send one request for each calendar year", { end_date: "is in the next year" });
  if (!get("SELECT 1 AS x FROM leave_types WHERE name = ?", type)) throw badRequest("Pick a leave type from the list");
  const clash = get("SELECT type, status FROM leaves WHERE emp_id = ? AND status IN ('Pending', 'Approved') AND start_date <= ? AND end_date >= ?", empId, end_date, start_date);
  if (clash) throw badRequest(`Those dates overlap with your ${clash.status.toLowerCase()} ${clash.type.toLowerCase()}`);
  const days = workingDays(start_date, end_date);
  if (!days) throw badRequest("Those dates are all weekends or holidays, so you don't need leave");
  const balance = balances(empId, start_date.slice(0, 4)).find((b) => b.type === type);
  if (balance.left !== null && days > balance.left) throw badRequest(`That needs ${days} ${days === 1 ? "day" : "days"}, and you have ${balance.left} of ${type.toLowerCase()} left`);
  return days;
}
