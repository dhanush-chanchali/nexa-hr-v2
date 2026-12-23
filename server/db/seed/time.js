// Sample punches, leave and rosters.
import { all, get, insert, run, tx, update } from "../connection.js";
import { addDays, eachDay, istDate, istTime, isWeekend, weekday } from "../../lib/dates.js";
import { makeRandom, seedFrom } from "./random.js";

const at = (date, minutes, seconds = 0) => new Date(Date.parse(`${date}T00:00:00+05:30`) + minutes * 60000 + seconds * 1000);

function punch(empId, date, from, to) {
  insert("attendance", {
    emp_id: empId, date, punch_in: istTime(from), punch_out: to && istTime(to), punch_in_at: from.toISOString(), punch_out_at: to && to.toISOString(),
    work_hours: to ? Number(((to - from) / 3600000).toFixed(6)) : 0, status: "Present", notes: "Sample",
  });
}

// One working day: in around nine, out around six, often with a lunch break punched.
function sampleDay(empId, date, now = null) {
  const r = makeRandom(seedFrom(`${empId}${date}`));
  const start = at(date, r.between(525, 588), r.between(0, 59));
  const lunch = at(date, r.between(765, 800), r.between(0, 59));
  const back = new Date(lunch.getTime() + r.between(32, 58) * 60000);
  const end = at(date, r.between(1065, 1145), r.between(0, 59));
  const spans = !now && r.chance(0.6) ? [[start, lunch], [back, end]] : [[start, end]];
  for (const [from, to] of spans) if (!now || from <= now) punch(empId, date, from, now && to > now ? null : to);
}

const closed = () => new Set(all("SELECT date FROM holidays WHERE optional = 0").map((h) => h.date));

// Fills every past working day that has no punch and no approved leave. About one day in 80 stays empty, as an absence.
export function fillAttendance(from, to) {
  const holidays = closed();
  const days = eachDay(from, to).filter((d) => !isWeekend(d) && !holidays.has(d));
  const leaves = all("SELECT emp_id, start_date, end_date FROM leaves WHERE status = 'Approved' AND end_date >= ?", from);
  const have = new Set(all("SELECT DISTINCT emp_id || date AS k FROM attendance WHERE date BETWEEN ? AND ?", from, to).map((r) => r.k));
  // Anyone who has signed in for real keeps their own record from then on.
  for (const e of all("SELECT e.id, e.join_date, e.exit_date, u.last_login_at FROM employees e LEFT JOIN users u ON u.emp_id = e.id WHERE e.reports_to IS NOT NULL OR e.id = 'EMP-1001'")) {
    const mine = leaves.filter((l) => l.emp_id === e.id);
    for (const d of days) {
      if (d < e.join_date || (e.exit_date && d > e.exit_date) || have.has(e.id + d)) continue;
      if (e.last_login_at && d >= istDate(new Date(e.last_login_at))) continue;
      if (mine.some((l) => d >= l.start_date && d <= l.end_date)) continue;
      if (e.id !== "EMP-1011" && makeRandom(seedFrom(`absent${e.id}${d}`)).chance(1 / 80)) continue;
      sampleDay(e.id, d);
    }
  }
}

const PATTERN = ["Casual Leave", "Earned Leave", "Sick Leave", "Casual Leave", "Earned Leave"];
const REASONS = { "Casual Leave": ["Family function", "Personal work", "Travelling home", "House move"], "Sick Leave": ["Fever", "Doctor's appointment", "Not feeling well"], "Earned Leave": ["Family holiday", "Annual holiday", "Trip with friends"] };

export function sampleLeaves(from, today) {
  const holidays = closed();
  const working = (d) => !isWeekend(d) && !holidays.has(d);
  for (const e of all("SELECT id, name, reports_to, join_date, exit_date FROM employees WHERE employment_type <> 'Contract' AND reports_to IS NOT NULL")) {
    const r = makeRandom(seedFrom(`leave${e.id}`));
    let day = addDays(from, r.between(10, 60));
    for (let i = 0; day < addDays(today, -4); i += 1) {
      const type = PATTERN[(i + r.between(0, 1)) % PATTERN.length];
      while (!working(day)) day = addDays(day, 1);
      let end = day;
      const length = type === "Earned Leave" ? r.between(3, 5) : r.between(1, 2);
      let days = 1;
      while (days < length) {
        end = addDays(end, 1);
        if (working(end)) days += 1;
      }
      const clash = get("SELECT 1 AS x FROM leaves WHERE emp_id = ? AND start_date <= ? AND end_date >= ?", e.id, end, day);
      if (!clash && day >= e.join_date && end < today && end.slice(0, 4) === day.slice(0, 4) && (!e.exit_date || end < e.exit_date)) {
        insert("leaves", { emp_id: e.id, emp_name: e.name, type, start_date: day, end_date: end, days, reason: r.pick(REASONS[type]), status: "Approved", applied_on: addDays(day, -r.between(1, 12)), decided_by: e.reports_to, decided_at: at(addDays(day, -1), 660).toISOString() });
      }
      day = addDays(end, r.between(38, 75));
    }
  }
  // What's happening now: some people away, and requests waiting for an answer.
  const next = (n) => {
    let d = addDays(today, n);
    while (!working(d)) d = addDays(d, 1);
    return d;
  };
  const plan = [
    ["EMP-1017", "Earned Leave", next(-1), next(5), "Family holiday", "Approved"], ["EMP-1025", "Casual Leave", next(0), next(0), "Personal work", "Approved"],
    ["EMP-1044", "Sick Leave", next(0), next(1), "Fever", "Approved"], ["EMP-1055", "Earned Leave", next(-2), next(1), "Annual holiday", "Approved"],
    ["EMP-1012", "Earned Leave", next(7), next(9), "Trip to Coorg", "Pending"], ["EMP-1016", "Casual Leave", next(5), next(5), "Family function", "Pending"],
    ["EMP-1018", "Sick Leave", next(2), next(2), "Dental appointment", "Pending"], ["EMP-1023", "Casual Leave", next(6), next(7), "House move", "Pending"],
    ["EMP-1035", "Earned Leave", next(12), next(15), "Annual holiday", "Pending"], ["EMP-1063", "Casual Leave", next(8), next(8), "Personal work", "Pending"],
    ["EMP-1020", "Casual Leave", next(9), next(9), "Family function", "Pending"],
  ];
  for (const [emp, type, start, wanted, reason, status] of plan) {
    const end = wanted.slice(0, 4) === start.slice(0, 4) ? wanted : `${start.slice(0, 4)}-12-31`; // a request stays inside one year
    if (get("SELECT 1 AS x FROM leaves WHERE emp_id = ? AND start_date <= ? AND end_date >= ?", emp, end, start)) continue;
    const e = get("SELECT name, reports_to FROM employees WHERE id = ?", emp);
    insert("leaves", { emp_id: emp, emp_name: e.name, type, start_date: start, end_date: end, days: eachDay(start, end).filter(working).length, reason, status, applied_on: addDays(today, -3), decided_by: status === "Approved" ? e.reports_to : null, decided_at: status === "Approved" ? at(addDays(today, -2), 700).toISOString() : null });
  }
}

function fillRoster(from, to) {
  const shift = Object.fromEntries(all("SELECT id, name FROM shifts").map((s) => [s.name, s.id]));
  const general = shift["General Day Shift"];
  if (!general) return;
  const holidays = closed();
  const days = eachDay(from, to).filter((d) => !isWeekend(d) && !holidays.has(d));
  all("SELECT id, department, designation FROM employees WHERE status = 'Active' ORDER BY id").forEach((e, i) => {
    for (const d of days) {
      const week = Math.floor(Date.parse(d) / 604800000);
      const name = e.department === "Operations" && (i + week) % 3 === 0 ? "Early Morning Shift" : /DevOps|Backend/.test(e.designation) && week % 2 ? "US Night Coverage" : "General Day Shift";
      run("INSERT OR IGNORE INTO shift_assignments (emp_id, date, shift_id) VALUES (?, ?, ?)", e.id, d, shift[name] || general);
    }
  });
}

// Keeps the sample company moving: called when the server starts and every half hour, in demo mode only.
export function topUp(now = new Date()) {
  const today = istDate(now);
  tx(() => {
    const until = get("SELECT value FROM settings WHERE key = 'demo_filled_until'")?.value || addDays(today, -1);
    // Finish sample days that were still open. Real punches never carry the note "Sample".
    for (const row of all("SELECT * FROM attendance WHERE notes = 'Sample' AND punch_out IS NULL")) {
      const end = at(row.date, 1080 + (row.id % 50), row.id % 60);
      if (end <= now) update("attendance", { punch_out: istTime(end), punch_out_at: end.toISOString(), work_hours: Number(((end - Date.parse(row.punch_in_at)) / 3600000).toFixed(6)) }, "id = ?", row.id);
    }
    if (until < addDays(today, -1)) fillAttendance(addDays(until, 1), addDays(today, -1));
    if (!isWeekend(today) && !closed().has(today)) {
      const waiting = all(`SELECT e.id FROM employees e LEFT JOIN users u ON u.emp_id = e.id WHERE e.status = 'Active' AND e.join_date <= ?
        AND u.last_login_at IS NULL AND e.id NOT IN ('EMP-1001', 'EMP-1010', 'EMP-1011') AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.emp_id = e.id AND a.date = ?)
        AND NOT EXISTS (SELECT 1 FROM leaves l WHERE l.emp_id = e.id AND l.status = 'Approved' AND ? BETWEEN l.start_date AND l.end_date)`, today, today, today);
      for (const e of waiting) if (!makeRandom(seedFrom(`late${e.id}${today}`)).chance(0.06)) sampleDay(e.id, today, now);
    }
    run("INSERT INTO settings (key, value) VALUES ('demo_filled_until', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", addDays(today, -1));
    const sunday = addDays(today, -weekday(today));
    fillRoster(sunday, addDays(sunday, 13));
  });
}
