import { all, get } from "../../db/connection.js";
import { addDays, addMonths, istDate } from "../../lib/dates.js";
import { dayStatuses } from "../attendance/service.js";

const yearsBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / (365.25 * 86400000);

// How likely someone is to leave, as points out of 100. Every point comes from a rule
// below, and each score lists the rules that applied. It's a prompt for a conversation, not a prediction.
export function flightRisk(today = istDate()) {
  const people = all(`
    SELECT e.id, e.name, e.department, e.designation, e.join_date, e.salary, g.salary_mid,
      (SELECT MAX(effective_from) FROM salary_history s WHERE s.emp_id = e.id) AS last_raise,
      (SELECT manager_rating FROM performance p WHERE p.emp_id = e.id ORDER BY p.id DESC LIMIT 1) AS rating,
      (SELECT COUNT(*) FROM exit_requests x WHERE x.emp_id = e.id AND x.status = 'Under Review') AS leaving
    FROM employees e LEFT JOIN grades g ON g.code = e.grade WHERE e.status = 'Active' AND e.employment_type = 'Full-time' AND e.reports_to IS NOT NULL`);
  return people.map((p) => {
    const factors = [];
    const add = (points, reason) => factors.push({ points, reason });
    const tenure = p.join_date ? yearsBetween(p.join_date, today) : 0;
    const sinceRaise = p.last_raise ? yearsBetween(p.last_raise, today) : tenure;
    if (p.leaving) add(60, "Has already resigned");
    if (tenure < 1) add(12, "Joined less than a year ago");
    else if (tenure >= 2 && tenure < 4) add(10, "Two to four years in, when many people move on");
    if (sinceRaise > 1.5) add(20, "No raise for over 18 months");
    else if (sinceRaise > 1) add(10, "No raise for over a year");
    if (p.salary && p.salary_mid) {
      const ratio = p.salary / p.salary_mid;
      if (ratio < 0.85) add(20, `Paid ${Math.round((1 - ratio) * 100)}% below the middle of their grade`);
      else if (ratio < 0.95) add(8, "Paid a little below the middle of their grade");
    }
    const absent = dayStatuses(p.id, addDays(today, -90), addDays(today, -1)).filter((d) => d.status === "absent").length;
    if (absent >= 4) add(16, `${absent} unexplained absences in 90 days`);
    else if (absent >= 2) add(8, `${absent} unexplained absences in 90 days`);
    if (p.rating >= 4.5 && sinceRaise > 0.6) add(10, "Top performer, last raise over seven months ago");
    if (p.rating && p.rating < 3) add(10, "Low score in the last review");
    const score = Math.min(100, factors.reduce((s, f) => s + f.points, 0));
    return { id: p.id, name: p.name, department: p.department, designation: p.designation, score, level: score >= 45 ? "High" : score >= 25 ? "Medium" : "Low", factors };
  }).sort((a, b) => b.score - a.score);
}

export function workforce(today = istDate()) {
  const yearAgo = addDays(today, -365);
  const headcount = get("SELECT COUNT(*) AS n FROM employees WHERE status = 'Active'").n;
  const leavers = get("SELECT COUNT(*) AS n FROM employees WHERE exit_date > ?", yearAgo).n;
  const joiners = get("SELECT COUNT(*) AS n FROM employees WHERE join_date > ? AND join_date <= ?", yearAgo, today).n;
  const average = headcount + leavers / 2 - joiners / 2;
  const months = Array.from({ length: 6 }, (_, i) => addMonths(today.slice(0, 7), i - 6));
  return {
    headcount, joiners, leavers,
    attrition: average ? Math.round((leavers / average) * 1000) / 10 : 0,
    average_tenure: Math.round(all("SELECT join_date FROM employees WHERE status = 'Active' AND join_date IS NOT NULL").reduce((s, e) => s + yearsBetween(e.join_date, today), 0) / Math.max(1, headcount) * 10) / 10,
    unpaid_by_month: months.map((month) => ({ month, days: get("SELECT COALESCE(SUM(lop_days), 0) AS n FROM payslips WHERE month = ?", month).n })),
    gender: all("SELECT COALESCE(gender, 'Not given') AS label, COUNT(*) AS n FROM employees WHERE status = 'Active' GROUP BY 1 ORDER BY 2 DESC"),
  };
}

// Facts from someone's own attendance over the last 30 days, with a plain threshold for each.
export function wellbeingSignals(empId, today = istDate()) {
  const days = dayStatuses(empId, addDays(today, -30), addDays(today, -1));
  const worked = days.filter((d) => d.worked_seconds > 0);
  const hours = worked.map((d) => d.worked_seconds / 3600);
  let streak = 0;
  let longest = 0;
  for (const d of days) {
    streak = d.status === "present" ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  }
  const average = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : 0;
  const longDays = hours.filter((h) => h > 10).length;
  const lastLeave = get("SELECT MAX(end_date) AS d FROM leaves WHERE emp_id = ? AND status = 'Approved' AND end_date < ?", empId, today)?.d;
  const sinceLeave = lastLeave ? Math.round((Date.parse(today) - Date.parse(lastLeave)) / 86400000) : null;
  return [
    { label: "Average working day", value: `${average.toFixed(1)} h`, watch: average > 9.5, hint: "Over 9.5 hours is worth watching" },
    { label: "Days over 10 hours", value: String(longDays), watch: longDays > 3, hint: "In the last 30 days" },
    { label: "Longest run without a day off", value: `${longest} ${longest === 1 ? "day" : "days"}`, watch: longest > 6, hint: "In the last 30 days" },
    { label: "Since your last leave", value: sinceLeave === null ? "No leave yet" : `${sinceLeave} days`, watch: sinceLeave === null || sinceLeave > 90, hint: "Try to take a break every three months" },
  ];
}
