import { all, get, insert, update } from "../../db/connection.js";
import { eachDay, istDate, istTime, isWeekend, monthEnd } from "../../lib/dates.js";
import { conflict } from "../../middleware/errors.js";

// A punch-in left open longer than this counts as a missed punch-out, so a
// forgotten one doesn't keep counting hours overnight.
export const MAX_SESSION_HOURS = 16;

function openSession(empId, now) {
  const oldest = new Date(now.getTime() - MAX_SESSION_HOURS * 3600000).toISOString();
  return get("SELECT * FROM attendance WHERE emp_id = ? AND punch_out IS NULL AND punch_in_at >= ? ORDER BY punch_in_at DESC LIMIT 1", empId, oldest);
}

function sessionSeconds(row) {
  if (!row.punch_out) return 0;
  if (row.punch_in_at && row.punch_out_at) return Math.max(0, Math.round((Date.parse(row.punch_out_at) - Date.parse(row.punch_in_at)) / 1000));
  return Math.round((row.work_hours || 0) * 3600);
}

const emptyDay = (date) => ({ date, first_in: null, last_in: null, last_out: null, worked_seconds: 0, sessions: 0, active: false, missed_punch_out: false, punches: [] });

// Adds up each day's sessions. worked_seconds covers finished sessions only;
// the browser adds the running one from open.punch_in_at.
function groupDays(rows, open) {
  const days = new Map();
  for (const row of rows) {
    if (!days.has(row.date)) days.set(row.date, { ...emptyDay(row.date), first_in: row.punch_in, punches: [] });
    const day = days.get(row.date);
    const isOpen = open?.id === row.id;
    day.sessions += 1;
    day.last_in = row.punch_in;
    day.last_out = row.punch_out;
    day.worked_seconds += sessionSeconds(row);
    day.active ||= isOpen;
    day.missed_punch_out ||= !row.punch_out && !isOpen;
    if (row.punch_in_at && (row.punch_out_at || isOpen)) day.punches.push({ in_at: row.punch_in_at, out_at: row.punch_out_at });
  }
  return days;
}

export function summary(empId, now = new Date()) {
  const open = openSession(empId, now);
  const workday = open ? open.date : istDate(now); // a night shift stays on the day it started
  const rows = all(`
    SELECT * FROM attendance WHERE emp_id = ? AND date IN (SELECT DISTINCT date FROM attendance WHERE emp_id = ? ORDER BY date DESC LIMIT 7)
    ORDER BY date DESC, id ASC`, empId, empId);
  const days = groupDays(rows, open);
  return {
    now: now.toISOString(),
    open: open ? { id: open.id, punch_in: open.punch_in, punch_in_at: open.punch_in_at } : null,
    today: days.get(workday) || emptyDay(workday),
    days: [...days.values()],
  };
}

export function punchIn(empId, now = new Date()) {
  const open = openSession(empId, now);
  if (open) throw conflict(`Already checked in at ${open.punch_in}`);
  insert("attendance", { emp_id: empId, date: istDate(now), punch_in: istTime(now), punch_in_at: now.toISOString(), status: "Present", notes: "Web" });
  return summary(empId, now);
}

export function punchOut(empId, now = new Date()) {
  const open = openSession(empId, now);
  if (!open) throw conflict("You are not checked in");
  const hours = Math.max(0, now.getTime() - Date.parse(open.punch_in_at)) / 3600000;
  update("attendance", { punch_out: istTime(now), punch_out_at: now.toISOString(), work_hours: Number(hours.toFixed(6)) }, "id = ?", open.id);
  const result = summary(empId, now);
  return { ...result, today: result.days.find((d) => d.date === open.date) || result.today };
}

export const holidaysBetween = (from, to) =>
  new Map(all("SELECT date, name FROM holidays WHERE optional = 0 AND date BETWEEN ? AND ?", from, to).map((h) => [h.date, h.name]));

// What each day was for one employee: present, leave, holiday, weekend, absent or upcoming.
// Today only turns into "absent" once it is over.
export function dayStatuses(empId, from, to, now = new Date()) {
  const today = istDate(now);
  const employee = get("SELECT join_date, exit_date FROM employees WHERE id = ?", empId);
  const punched = groupDays(all("SELECT * FROM attendance WHERE emp_id = ? AND date BETWEEN ? AND ? ORDER BY date, id", empId, from, to), openSession(empId, now));
  const holidays = holidaysBetween(from, to);
  const leaves = all("SELECT type, start_date, end_date FROM leaves WHERE emp_id = ? AND status = 'Approved' AND start_date <= ? AND end_date >= ?", empId, to, from);

  return eachDay(from, to).map((date) => {
    const day = punched.get(date);
    const leave = leaves.find((l) => date >= l.start_date && date <= l.end_date);
    const base = { date, first_in: day?.first_in || null, last_out: day?.last_out || null, worked_seconds: day?.worked_seconds || 0, active: !!day?.active, missed_punch_out: !!day?.missed_punch_out && !day.active };
    let status = "absent";
    let note = null;
    if (day) status = "present";
    else if ((employee.join_date && date < employee.join_date) || (employee.exit_date && date > employee.exit_date)) status = "none";
    else if (holidays.has(date)) [status, note] = ["holiday", holidays.get(date)];
    else if (isWeekend(date)) status = "weekend";
    else if (leave) [status, note] = ["leave", leave.type];
    else if (date >= today) status = "upcoming";
    return { ...base, status, note };
  });
}

export function monthView(empId, month, now = new Date()) {
  const days = dayStatuses(empId, `${month}-01`, monthEnd(month), now);
  const counts = { present: 0, absent: 0, leave: 0, holiday: 0, weekend: 0 };
  for (const d of days) if (d.status in counts) counts[d.status] += 1;
  const worked = days.filter((d) => d.worked_seconds > 0);
  return { month, today: istDate(now), days, counts, average_seconds: worked.length ? Math.round(worked.reduce((s, d) => s + d.worked_seconds, 0) / worked.length) : 0 };
}

// Days that aren't paid: absences, and approved leave of an unpaid type.
export function unpaidDays(empId, month, now = new Date()) {
  const unpaidTypes = new Set(all("SELECT name FROM leave_types WHERE paid = 0").map((t) => t.name));
  return dayStatuses(empId, `${month}-01`, monthEnd(month), now)
    .filter((d) => ["absent", "none"].includes(d.status) || (d.status === "leave" && unpaidTypes.has(d.note))).length;
}

export function todayBoard(ids, now = new Date()) {
  const date = istDate(now);
  return ids.map((id) => {
    const [day] = dayStatuses(id, date, date, now);
    const status = day.active ? "Working" : day.status === "present" ? "Checked out" : day.status === "leave" ? "On leave" : day.status === "upcoming" ? "Not in yet" : day.status === "holiday" ? "Holiday" : "Weekly off";
    return { emp_id: id, status, first_in: day.first_in, note: day.note };
  });
}

