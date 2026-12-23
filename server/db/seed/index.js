import { config } from "../../config.js";
import { all, get, insert, run, tx, update } from "../connection.js";
import { hashPassword, temporaryPassword } from "../../lib/crypto.js";
import { addDays, addMonths, istDate } from "../../lib/dates.js";
import { finaliseRun } from "../../modules/payroll/service.js";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "./accounts.js";
import { seedCompany, seedHolidays } from "./company.js";
import { sampleContent } from "./content.js";
import { LEAVERS, PEOPLE } from "./people.js";
import { makeRandom, seedFrom } from "./random.js";
import { seedRoles } from "./roles.js";
import { fillAttendance, sampleLeaves, topUp } from "./time.js";

const gradeFor = (salary) => (salary >= 280000 ? "L8" : salary >= 200000 ? "L7" : salary >= 125000 ? "L6" : salary >= 105000 ? "L5" : salary >= 80000 ? "L4" : salary >= 67000 ? "L3" : salary >= 55000 ? "L2" : "L1");
// Tables that keep a copy of someone's name.
const NAMED = [["leaves", "emp_id", "emp_name"], ["expenses", "emp_id", "emp_name"], ["hr_requests", "emp_id", "emp_name"], ["travel_requests", "emp_id", "emp_name"], ["exit_requests", "emp_id", "emp_name"], ["kudos", "sender_id", "sender_name"], ["kudos", "recipient_id", "recipient_name"]];

function saveSamplePeople() {
  // The old database and the old screens disagreed about who some ids were. The full list of 61 wins.
  // Emails are parked first, because one person moves from one id to another.
  for (const [id, , email] of PEOPLE) run("UPDATE employees SET email = id || '@moving' WHERE id = ? AND email <> ?", id, email);
  const contractor = ["EMP-1070", "Farhan Ali", "farhan.ali@company.com", "Engineering", "Contract Developer", "Bangalore", 90000, "employee", "EMP-1010", "Male", addDays(istDate(), -150)];
  for (const [id, name, email, department, designation, location, salary, role, reports_to, gender, join_date, exit_date] of [...PEOPLE, ...LEAVERS, contractor]) {
    const row = {
      name, email, department, designation, location, salary, role, reports_to, gender, join_date, exit_date: exit_date || null, status: exit_date ? "Inactive" : "Active", grade: gradeFor(salary), legal_entity_id: 1,
      phone: `+91 90000 1${id.slice(4)}`, avatar: name.split(" ").map((w) => w[0]).join("").slice(0, 2), employment_type: id === "EMP-1070" ? "Contract" : "Full-time",
    };
    if (get("SELECT 1 AS x FROM employees WHERE id = ?", id)) {
      update("employees", row, "id = ?", id);
      for (const [table, key, column] of NAMED) run(`UPDATE ${table} SET ${column} = ? WHERE ${key} = ?`, name, id);
    } else insert("employees", { id, ...row });

    // Made-up personal details. ID numbers start with zeros so they can't belong to anyone.
    const r = makeRandom(seedFrom(id));
    const digits = (n) => Array.from({ length: n }, () => r.between(0, 9)).join("");
    if (!get("SELECT 1 AS x FROM employee_private WHERE emp_id = ?", id)) {
      insert("employee_private", {
        emp_id: id, dob: `${r.between(1978, 2000)}-${String(r.between(1, 12)).padStart(2, "0")}-${String(r.between(1, 28)).padStart(2, "0")}`, personal_email: `${email.split("@")[0]}@example.com`,
        address: `${r.between(1, 90)}, ${r.pick(["Lake View Road", "Garden Street", "Station Road", "Park Avenue"])}, ${location}`, blood_group: r.pick(["A+", "B+", "O+", "AB+", "O-"]),
        emergency_name: `${r.pick(["Asha", "Ramesh", "Lata", "Suresh"])} ${name.split(" ").at(-1)}`, emergency_relation: r.pick(["Parent", "Partner", "Sibling"]), emergency_phone: `+91 90000 3${digits(4)}`,
        pan: `ZZZPZ${digits(4)}Z`, aadhaar: `0000${digits(8)}`, uan: `0000${digits(8)}`, bank_name: r.pick(["HDFC Bank", "ICICI Bank", "State Bank of India", "Axis Bank"]), bank_account: `0000${digits(8)}`, ifsc: "DEMO0000000",
      });
    }
    if (!get("SELECT 1 AS x FROM job_history WHERE emp_id = ?", id)) {
      insert("job_history", { emp_id: id, department, designation, location, reports_to, status: "Active", effective_from: join_date, effective_to: exit_date || null, reason: "Joined" });
      if (exit_date) insert("job_history", { emp_id: id, department, designation, location, reports_to, status: "Inactive", effective_from: exit_date, reason: "Left the company" });
    }
    if (!get("SELECT 1 AS x FROM salary_history WHERE emp_id = ?", id)) {
      const today = istDate();
      const raise = `${today >= `${today.slice(0, 4)}-04-01` ? today.slice(0, 4) : Number(today.slice(0, 4)) - 1}-04-01`;
      // Most people had a raise in April; a few were passed over, which shows up in the analytics.
      if (join_date < addDays(raise, -120) && (id === "EMP-1011" || !makeRandom(seedFrom(`raise${id}`)).chance(0.12))) {
        insert("salary_history", { emp_id: id, monthly_gross: Math.round((salary * 0.92) / 500) * 500, effective_from: join_date, effective_to: addDays(raise, -1), reason: "Joining salary" });
        insert("salary_history", { emp_id: id, monthly_gross: salary, effective_from: raise, reason: "Yearly review" });
      } else insert("salary_history", { emp_id: id, monthly_gross: salary, effective_from: join_date, reason: "Joining salary" });
    }
  }
}

function addAccount(empId, email, password, roles, mustChange = 0) {
  let user = get("SELECT id FROM users WHERE emp_id = ?", empId);
  if (!user) user = { id: insert("users", { emp_id: empId, email, password_hash: hashPassword(password), must_change_password: mustChange, created_at: new Date().toISOString() }) };
  for (const role of roles) run("INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)", user.id, role);
}

function seedDemo(log) {
  log("Filling the sample company. This takes a few seconds, once.");
  const today = istDate();
  const month = today.slice(0, 7);
  const firstMonth = addMonths(month, -12);
  tx(() => {
    saveSamplePeople();
    seedHolidays();
    const extra = Object.fromEntries(DEMO_ACCOUNTS.map((a) => [a.empId, a.role]));
    const managers = new Set(all("SELECT DISTINCT reports_to AS id FROM employees WHERE reports_to IS NOT NULL").map((r) => r.id));
    for (const e of all("SELECT id, email, employment_type FROM employees WHERE status = 'Active'")) {
      const roles = new Set(e.employment_type === "Contract" ? ["contractor"] : ["employee"]);
      if (extra[e.id]) roles.add(extra[e.id]);
      if (managers.has(e.id)) roles.add("manager");
      addAccount(e.id, e.email, DEMO_PASSWORD, roles);
    }
    sampleContent(today);
    sampleLeaves(`${firstMonth}-01`, today);
    fillAttendance(`${firstMonth}-01`, addDays(today, -1));
    for (let i = 0; i < 12; i += 1) {
      const m = addMonths(firstMonth, i);
      if (!get("SELECT 1 AS x FROM payroll_runs WHERE month = ?", m)) finaliseRun(m, "EMP-1034", new Date(`${addMonths(m, 1)}-01T10:00:00+05:30`));
    }
    run("INSERT INTO settings (key, value) VALUES ('demo_seed', '1')");
  });
}

// A real installation starts with one administrator and nothing else.
function seedAdmin(log) {
  if (get("SELECT 1 AS x FROM users LIMIT 1")) return;
  const email = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || temporaryPassword();
  tx(() => {
    let person = get("SELECT id FROM employees WHERE email = ? COLLATE NOCASE", email);
    if (!person) {
      person = { id: "EMP-1000" };
      insert("employees", { id: person.id, name: process.env.ADMIN_NAME || "Administrator", email, department: "Executive", designation: "Administrator", location: "Bangalore", salary: 0, role: "director", join_date: istDate(), legal_entity_id: 1 });
    }
    addAccount(person.id, email, password, ["super_admin", "employee"], 1);
  });
  log(`Administrator account: ${email}${process.env.ADMIN_PASSWORD ? "" : `  one-time password: ${password}`}`);
}

export async function seedIfNeeded({ log = () => {} } = {}) {
  tx(() => {
    seedRoles();
    seedCompany();
  });
  if (!config.demoMode) return seedAdmin(log);
  if (!get("SELECT 1 AS x FROM settings WHERE key = 'demo_seed'")) seedDemo(log);
  topUp();
}
export { topUp };
