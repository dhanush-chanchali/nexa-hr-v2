// Company set-up that every new database needs. Existing values are never overwritten.
import { get, insert, run } from "../connection.js";
import { weekday } from "../../lib/dates.js";

const LOCATIONS = [
  ["Bangalore", "Karnataka", 12.9716, 77.5946], ["Hyderabad", "Telangana", 17.4435, 78.3772], ["Pune", "Maharashtra", 18.5204, 73.8567], ["Mumbai", "Maharashtra", 19.076, 72.8777],
  ["Delhi", "Delhi", 28.6139, 77.209], ["Chennai", "Tamil Nadu", 13.0827, 80.2707], ["Kolkata", "West Bengal", 22.5726, 88.3639],
];
const GRADES = [
  ["L1", "Associate", 40000, 55000, 65000], ["L2", "Executive", 55000, 65000, 75000], ["L3", "Specialist", 65000, 74000, 85000], ["L4", "Senior", 80000, 92000, 110000],
  ["L5", "Lead", 105000, 125000, 150000], ["L6", "Manager", 125000, 150000, 190000], ["L7", "Head", 180000, 220000, 280000], ["L8", "Director", 280000, 350000, 450000],
];
const LEAVE_TYPES = [["Casual Leave", 12, 1], ["Sick Leave", 10, 1], ["Earned Leave", 15, 1], ["Maternity Leave", 182, 1], ["Paternity Leave", 10, 1], ["Loss of Pay", null, 0]];
const DEPARTMENTS = [["Executive", "EXEC"], ["Engineering", "ENG"], ["Sales", "SALES"], ["HR", "HR"], ["Finance", "FIN"], ["Marketing", "MKT"], ["Operations", "OPS"]];
const SETTINGS = { company_name: "NEXA Enterprise Technologies Ltd.", work_hours: "09:00 AM - 06:00 PM IST", notice_period_days: "60", casual_leaves: "12", sick_leaves: "10", earned_leaves: "15", ai_model: "deepseek-r1:8b" };
const SHIFTS = [["General Day Shift", "09:00", "18:00", 15, "Standard"], ["Early Morning Shift", "06:00", "15:00", 15, "Rotational"], ["US Night Coverage", "21:00", "06:00", 30, "Night Allowance"], ["Flexible Remote Roster", "10:00", "19:00", 60, "Flexible"]];

// optional = people may choose to take it. Dates that follow the moon can shift by a day.
export const HOLIDAYS = [
  ["2025-12-25", "Christmas Day"], ["2026-01-01", "New Year's Day", 1], ["2026-01-14", "Makar Sankranti", 1], ["2026-01-26", "Republic Day"], ["2026-03-04", "Holi"],
  ["2026-03-21", "Eid al-Fitr", 1], ["2026-04-03", "Good Friday"], ["2026-05-01", "Labour Day"], ["2026-08-15", "Independence Day"], ["2026-08-28", "Raksha Bandhan", 1],
  ["2026-09-14", "Ganesh Chaturthi"], ["2026-10-02", "Gandhi Jayanti"], ["2026-10-20", "Dussehra"], ["2026-11-08", "Diwali"], ["2026-11-09", "Diwali holiday"], ["2026-11-24", "Guru Nanak Jayanti"],
  ["2026-12-25", "Christmas Day"], ["2027-01-01", "New Year's Day", 1], ["2027-01-14", "Makar Sankranti", 1], ["2027-01-26", "Republic Day"], ["2027-03-06", "Maha Shivaratri", 1],
  ["2027-03-10", "Eid al-Fitr", 1], ["2027-03-22", "Holi"], ["2027-03-26", "Good Friday"], ["2027-05-01", "Labour Day"], ["2027-08-15", "Independence Day"], ["2027-10-02", "Gandhi Jayanti"],
  ["2027-10-09", "Dussehra"], ["2027-10-29", "Diwali"], ["2027-12-25", "Christmas Day"],
];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const empty = (table) => !get(`SELECT 1 AS x FROM ${table} LIMIT 1`);

export function seedCompany() {
  for (const [key, value] of Object.entries(SETTINGS)) run("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", key, value);
  if (empty("legal_entities")) insert("legal_entities", { id: 1, name: get("SELECT value FROM settings WHERE key = 'company_name'").value });
  for (const [name, state, latitude, longitude] of LOCATIONS) run("INSERT OR IGNORE INTO locations (name, state, latitude, longitude, geofence_m) VALUES (?, ?, ?, ?, 200)", name, state, latitude, longitude);
  for (const g of GRADES) run("INSERT OR IGNORE INTO grades (code, name, salary_min, salary_mid, salary_max) VALUES (?, ?, ?, ?, ?)", ...g);
  const quota = { "Casual Leave": "casual_leaves", "Sick Leave": "sick_leaves", "Earned Leave": "earned_leaves" };
  LEAVE_TYPES.forEach(([name, days, paid], i) => run("INSERT OR IGNORE INTO leave_types (name, annual_quota, paid, sort) VALUES (?, ?, ?, ?)", name,
    quota[name] ? Number(get("SELECT value FROM settings WHERE key = ?", quota[name]).value) || days : days, paid, i));
  for (const [name, code] of DEPARTMENTS) run("INSERT OR IGNORE INTO departments (name, code, budget) VALUES (?, ?, 0)", name, code);
  if (empty("shifts")) for (const [name, start_time, end_time, grace_mins, type] of SHIFTS) insert("shifts", { name, start_time, end_time, grace_mins, type });
}

export function seedHolidays() {
  run("DELETE FROM holidays WHERE date = '2027-03-23' AND name = 'Holi'"); // the old list was a day out
  for (const [date, name, optional = 0] of HOLIDAYS) {
    if (!get("SELECT 1 AS x FROM holidays WHERE date = ?", date)) insert("holidays", { name, date, day: DAYS[weekday(date)], type: optional ? "Optional Holiday" : "Public Holiday", optional });
  }
}
