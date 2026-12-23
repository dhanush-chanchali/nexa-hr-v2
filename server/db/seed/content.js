// Sample announcements, claims, reviews, candidates and so on. All dates are counted back from today.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "../../config.js";
import { all, get, insert, run, update } from "../connection.js";
import { sha256 } from "../../lib/crypto.js";
import { addDays, addMonths, isWeekend, weekday } from "../../lib/dates.js";
import { textPdf } from "../../lib/pdf.js";
import { makeRandom } from "./random.js";

const iso = (date, time = "10:30") => new Date(`${date}T${time}:00+05:30`).toISOString();

// The first version of the app came with a few example rows. They mention features that are gone
// and dates that have passed, so they are swapped for the ones below. Anything else is kept.
function clearOldSamples() {
  const gone = [
    ["announcements", "title", ["NEXA HR v2.0 Enterprise Release & Production Launch", "Annual Healthcare & Wellness Checkup Camp", "Updated Remote Work & Hybrid Punch-In Policy"]],
    ["goals", "title", ["Deploy Enterprise NEXA HRMS Platform", "Integrate Local DeepSeek AI Copilot", "Conduct Security & RBAC Audit"]],
    ["recruitment", "email", ["dev.sharma@example.com", "pooja.nair@example.com"]],
    ["recruitment", "name", ["Karan Malhotra", "Simran Kaur", "Nikhil Joshi"]],
    ["performance", "cycle", ["FY26 H1 Review"]],
    ["expenses", "receipt_url", ["receipt_104.pdf", "receipt_105.pdf", "receipt_106.pdf"]],
    ["leaves", "reason", ["Attending family ceremony", "Viral flu recovery", "Annual vacation"]],
    ["timesheets", "project", ["NEXA HR v2 Core"]],
    ["travel_requests", "destination", ["Singapore Innovation Center", "Mumbai Financial District"]],
    ["hr_requests", "subject", ["Dual Monitor Setup for Engineering Station", "Tax Exemption for Rent Allowance (HRA)"]],
    ["exit_requests", "reason", ["Pursuing higher studies (Master of Science in Artificial Intelligence)"]],
    ["documents", "title", ["Employment Offer Letter & Contract", "Form 16 Tax Certificate (FY 2025-26)", "National Identity Proof (Aadhaar / PAN)", "Signed NDA & Intellectual Property Agreement"]],
    ["trainings", "title", ["Information Security & ISO 27001 Data Privacy", "Enterprise AI Engineering with DeepSeek & LLMs", "POSH & Workplace Professional Ethics 2026", "Advanced High-Scale React 18 Architecture"]],
  ];
  for (const [table, column, values] of gone) for (const v of values) run(`DELETE FROM ${table} WHERE ${column} = ?${table === "documents" ? " AND file_id IS NULL" : ""}`, v);
  for (const start of ["Huge shoutout to Ashish for implementing local DeepSeek", "Fantastic work unblocking the sprint", "Inspiring leadership during our quarterly"]) run("DELETE FROM kudos WHERE message LIKE ? || '%'", start);
  // Three example punches with no real time behind them.
  run("DELETE FROM attendance WHERE date = '2026-10-19' AND punch_in_at IS NULL AND punch_out IS NULL AND notes IN ('On time', 'Early punch-in')");
}

export function sampleContent(today) {
  clearOldSamples();
  const r = makeRandom(2026);
  const ago = (n) => addDays(today, -n);
  const workday = (d) => (isWeekend(d) ? addDays(d, -2) : d);
  const people = all("SELECT * FROM employees WHERE status = 'Active' ORDER BY id");
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const decided = (e, date) => ({ decided_by: e.reports_to, decided_at: iso(date, "16:10") });

  for (const [title, content, category, author, days, pinned] of [
    ["Office hours over the year-end", "All offices are closed on 25 December. The week after is a normal working week, and you can work from home if your manager agrees. If you plan to take leave, please send your request by Friday.", "Company News", "Sneha Reddy", 1, 1],
    ["Payslips are ready", "This month's payslips are now under Payslips. Check your bank details in your profile and tell payroll if anything looks wrong.", "Company News", "Nikhil Pandey", 6, 0],
    ["Welcome to our newest colleagues", "Abhinav Mishra has joined Operations and Pooja Sharma has joined Engineering. Say hello if you see them around.", "Events & Culture", "Sneha Reddy", 15, 0],
    ["Health check-up camp", "Free health check-ups at every office next month. Dates for each location will follow. Family members are welcome.", "Events & Culture", "Sneha Reddy", 24, 0],
    ["Security training is due", "Everyone needs to finish the information security course this quarter. It takes about three hours and you can stop and pick it up again.", "Policy Update", "Aditya Kumar", 33, 0],
  ]) insert("announcements", { title, content, category, author, audience: "All Employees", pinned, created_at: ago(days) });

  for (const [from, to, badge, message, days, likes] of [
    ["EMP-1010", "EMP-1011", "Problem Solver", "Found the cause of the slow sign-in in one afternoon and fixed it before anyone had to ask twice.", 2, 14],
    ["EMP-1020", "EMP-1025", "Customer Hero", "Stayed with a worried customer until everything worked again. They wrote in to say thank you.", 5, 21],
    ["EMP-1001", "EMP-1030", "Great Leader", "The open enrolment week ran without a single missed deadline. Thank you, Sneha.", 8, 32],
    ["EMP-1011", "EMP-1012", "Team Player", "Took over my release while I was on leave and left better notes than I ever do.", 12, 17],
    ["EMP-1040", "EMP-1044", "Above and Beyond", "Closed the quarter two days early and still answered everyone's questions.", 16, 11],
    ["EMP-1050", "EMP-1053", "Fast Learner", "Two months in and already writing pieces the whole team shares.", 21, 19],
    ["EMP-1060", "EMP-1062", "Problem Solver", "Rebuilt the delivery plan after the storm so no order went out late.", 27, 9],
    ["EMP-1014", "EMP-1016", "Team Player", "Patient, careful reviews. My code is better for it.", 34, 13],
  ]) insert("kudos", { sender_id: from, sender_name: byId[from].name, recipient_id: to, recipient_name: byId[to].name, badge_type: badge, message, likes, created_at: ago(days) });

  // Claims
  const claims = [["Client visit by cab", "Travel & Fuel", 600, 3400, "Uber"], ["Home broadband", "Broadband Allowance", 999, 1500, "Airtel"], ["Team lunch", "Meals", 1800, 6200, "Barbeque Nation"], ["Keyboard and stand", "Office Equipment", 2400, 5200, "Amazon"], ["Train to client office", "Travel & Fuel", 1100, 4200, "IRCTC"], ["Conference ticket", "Training", 3500, 9000, "HasGeek"]];
  for (let i = 0; i < 46; i += 1) {
    const e = i < 7 ? byId["EMP-1011"] : r.pick(people);
    const [title, category, lo, hi, merchant] = i < 7 ? claims[i % 6] : r.pick(claims);
    const days = i < 7 ? 4 + i * 24 : r.between(2, 170);
    const date = workday(ago(days));
    if (date < e.join_date) continue;
    const status = days < 14 ? "Pending" : r.chance(0.9) ? "Approved" : "Rejected";
    insert("expenses", { emp_id: e.id, emp_name: e.name, title, category, amount: r.between(lo / 10, hi / 10) * 10, date, merchant, payment_mode: r.pick(["UPI", "Personal card", "Cash"]), description: null, status, ...(status === "Pending" ? {} : decided(e, addDays(date, 4))) });
  }

  // Timesheets for the project teams
  const projects = [["Customer portal", ["Sign-in and accounts", "Search", "Bug fixes"]], ["Mobile app", ["Offline mode", "Release testing"]], ["Data platform", ["Nightly loads", "Dashboards"]]];
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  for (const e of people.filter((p) => p.department === "Engineering" && p.id !== "EMP-1010")) {
    for (let w = 1; w <= 8; w += 1) {
      const week = addDays(monday, -7 * w);
      if (week < e.join_date) continue;
      const [project, tasks] = r.pick(projects);
      const day = () => r.between(14, 17) / 2;
      const d = { monday: day(), tuesday: day(), wednesday: day(), thursday: day(), friday: day() };
      insert("timesheets", { emp_id: e.id, week_start: week, project, task: r.pick(tasks), ...d, total_hours: Object.values(d).reduce((a, b) => a + b, 0), status: w === 1 ? "Submitted" : "Approved" });
    }
  }

  for (const [id, destination, purpose, start, end, cost, status] of [
    ["EMP-1011", "Bangalore", "Design review with the platform team", 26, 28, 21000, "Pending"], ["EMP-1020", "Mumbai", "Contract meeting with a banking client", 12, 13, 26000, "Pending"],
    ["EMP-1023", "Delhi", "Quarterly review with a key account", 19, 20, 19500, "Pending"], ["EMP-1014", "Pune", "Architecture workshop", -40, -38, 17000, "Approved"],
    ["EMP-1011", "Pune", "Launch week with the customer", -68, -65, 24500, "Approved"], ["EMP-1062", "Chennai", "Warehouse visit", -55, -53, 15800, "Approved"], ["EMP-1056", "Singapore", "Growth conference", -90, -86, 118000, "Rejected"],
  ]) {
    const e = byId[id];
    insert("travel_requests", { emp_id: id, emp_name: e.name, destination, purpose, departure_date: addDays(today, start), return_date: addDays(today, end), estimated_cost: cost, status, created_at: addDays(today, Math.min(-3, start - 14)), ...(status === "Pending" ? {} : decided(e, addDays(today, start - 10))) });
  }

  for (const [id, category, subject, description, priority, status, days] of [
    ["EMP-1011", "IT Equipment", "Second monitor for my desk", "A 27-inch screen would help with side-by-side work.", "Medium", "In Progress", 6],
    ["EMP-1012", "Payroll Query", "Question about my October payslip", "I'd like to understand how the income tax line was worked out.", "High", "Open", 3],
    ["EMP-1026", "Letter Request", "Address proof for a bank account", "Please send a letter confirming my address.", "Low", "Open", 2],
    ["EMP-1053", "IT Equipment", "Laptop battery runs out quickly", "It lasts about an hour. It may need a new battery.", "High", "Open", 1],
    ["EMP-1045", "Policy Question", "Working from another city", "Can I work from Kochi for two weeks in January?", "Medium", "In Progress", 5],
    ["EMP-1066", "Leave & Attendance", "Missing punch on Tuesday", "I forgot to check out. Can this be corrected?", "Medium", "Resolved", 19],
    ["EMP-1011", "Letter Request", "Employment letter for a visa", "Needed for a visit visa.", "Medium", "Resolved", 48],
  ]) insert("hr_requests", { emp_id: id, emp_name: byId[id].name, category, subject, description, priority, status, created_at: ago(days) });

  for (const [name, role, department, experience, stage, days, notes] of [
    ["Dev Sharma", "Senior Full-Stack Engineer", "Engineering", "6 years", "Interview", 12, "Strong on Node and React. Second round next week."],
    ["Ishita Rao", "Senior Full-Stack Engineer", "Engineering", "5 years", "Screening", 6, "Good writing sample. Notice period of 60 days."],
    ["Pooja Nair", "Product Designer", "Engineering", "4 years", "Offer", 28, "Everyone on the panel said yes."],
    ["Zubin Daruwala", "Product Designer", "Engineering", "7 years", "Interview", 17, "Portfolio review done."],
    ["Karan Malhotra", "Account Executive", "Sales", "4 years", "Interview", 15, "Knows the banking market well."],
    ["Sara Thomas", "Account Executive", "Sales", "3 years", "Applied", 2, null], ["Omkar Patil", "Cloud Engineer", "Engineering", "5 years", "Screening", 8, "Check hands-on Kubernetes experience."],
    ["Meghna Das", "HR Business Partner", "HR", "8 years", "Applied", 3, null], ["Aman Gill", "Financial Analyst", "Finance", "2 years", "Applied", 1, null],
    ["Ritika Sen", "Content Writer", "Marketing", "3 years", "Rejected", 34, "Wants a fully remote role."], ["Yusuf Ansari", "Operations Analyst", "Operations", "4 years", "Hired", 45, "Joins next month."],
  ]) insert("recruitment", { name, role, department, experience, email: `${name.toLowerCase().replace(" ", ".")}@example.com`, phone: `+91 90000 2${String(r.between(1000, 9999))}`, stage, resume_score: null, ai_notes: notes, status: ["Hired", "Rejected"].includes(stage) ? stage : "Active", applied_date: ago(days) });

  // Reviews: two half-years, for everyone who was here
  const fy = (d) => (Number(d.slice(5, 7)) >= 4 ? Number(d.slice(0, 4)) : Number(d.slice(0, 4)) - 1);
  const half = (d) => [4, 5, 6, 7, 8, 9].includes(Number(d.slice(5, 7)));
  const cycles = half(today) ? [[`H1 ${fy(today) - 1}-${String(fy(today)).slice(2)}`, `${fy(today) - 1}-07-01`], [`H2 ${fy(today) - 1}-${String(fy(today)).slice(2)}`, `${fy(today)}-01-01`]]
    : [[`H2 ${fy(today) - 1}-${String(fy(today)).slice(2)}`, `${fy(today)}-01-01`], [`H1 ${fy(today)}-${String(fy(today) + 1).slice(2)}`, `${fy(today)}-07-01`]];
  const FEEDBACK = {
    high: ["Consistently strong work, and people come to them first when something is hard.", "Took on more this half and delivered all of it."],
    mid: ["Reliable and thoughtful. Ready to own a larger piece of work.", "Good half. Next step is speaking up earlier when plans slip."],
    low: ["Needs more support with planning. We've agreed weekly check-ins.", "A difficult half. We've set two clear goals for the next one."],
  };
  for (const [cycle, before] of cycles) {
    for (const e of people.filter((p) => p.reports_to && p.employment_type !== "Contract" && p.join_date < before)) {
      const manager = e.id === "EMP-1011" ? 4.5 : Math.min(5, Math.max(2.4, Math.round((3.1 + r.next() * 1.5 + (r.next() - 0.5)) * 10) / 10));
      insert("performance", { emp_id: e.id, cycle, self_rating: Math.min(5, Math.round((manager + r.next() * 0.6 - 0.1) * 10) / 10), manager_rating: manager, feedback: r.pick(FEEDBACK[manager >= 4.2 ? "high" : manager >= 3 ? "mid" : "low"]), goals_achieved: r.pick(["Met three of four goals", "Met all goals", "Met two of three goals"]), strengths: r.pick(["Ownership, clear writing", "Teamwork, attention to detail", "Customer focus", "Planning, follow-through"]), status: "Completed" });
    }
  }

  const goals = { Engineering: ["Cut page load time to under two seconds", "Bring test coverage to 80%", "Move nightly jobs to the new platform"], Sales: ["Sign four new accounts", "Renew every key account", "Shorten the sales cycle to 40 days"], HR: ["Fill open roles within 45 days", "Run stay interviews with every team"], Finance: ["Close each month in four days", "Automate vendor payments"], Marketing: ["Double newsletter sign-ups", "Publish two customer stories a month"], Operations: ["Deliver 98% of orders on time", "Cut packing waste by a fifth"], Executive: ["Open the Chennai office"] };
  for (const e of people.filter((p) => p.employment_type !== "Contract")) {
    goals[e.department].slice(0, e.id === "EMP-1011" ? 3 : r.between(1, 2)).forEach((title, i) => {
      const progress = e.id === "EMP-1011" ? [70, 45, 100][i] : r.between(2, 20) * 5;
      insert("goals", { emp_id: e.id, title, category: r.pick(["Delivery", "Quality", "Growth"]), target_date: addDays(today, progress >= 100 ? -12 : r.between(20, 98)), progress, status: progress >= 100 ? "Completed" : "In Progress", key_results: null });
    });
  }

  // Courses
  const courses = [["Information security basics", "Compliance", "3 hours", "Aditya Kumar", 4, -10, 0.8], ["Respect at work (POSH)", "Compliance", "2 hours", "Simran Kaur", 3, 21, 0.7], ["Giving useful feedback", "Leadership", "2 hours", "Lavanya Subramani", 3, null, 0.4], ["Writing clearly at work", "Communication", "4 hours", "Lavanya Subramani", 5, null, 0.3], ["Working safely with AI tools", "Technical", "3 hours", "Vikram Rao", 4, null, 0.3]];
  for (const [title, category, duration, instructor, modules, due, share] of courses) {
    const id = insert("trainings", { title, category, duration, instructor, modules, rating: null, status: "Open", progress: 0 });
    for (const e of people) {
      const me = e.id === "EMP-1011";
      if (!me && due === null && !r.chance(share)) continue;
      if (me && ["Leadership", "Technical"].includes(category)) continue;
      const done = me ? title.startsWith("Information") : r.chance(due === null ? 0.5 : share);
      const progress = done ? 100 : Math.round((r.between(0, modules - 1) / modules) * 100);
      const finished = ago(r.between(15, 80));
      insert("enrollments", { training_id: id, emp_id: e.id, progress, due_date: due === null ? null : addDays(today, due), completed_at: done ? iso(finished) : null, certificate_no: done ? `NX-${id}-${e.id.slice(4)}-${finished.replaceAll("-", "")}` : null });
    }
  }

  // First weeks for people who joined in the last four months
  const steps = [["Sign the offer letter and contract", "New hire", -7], ["Set up laptop and accounts", "IT", 0], ["Meet your buddy", "New hire", 0], ["Add bank and tax details", "New hire", 3], ["Finish the security course", "New hire", 14], ["Agree first goals", "Manager", 14], ["30-day check-in", "HR", 30]];
  for (const e of people.filter((p) => p.join_date > ago(120) && p.employment_type !== "Contract")) {
    for (const [title, owner, offset] of steps) {
      const due = addDays(e.join_date, offset);
      const done = due < ago(8) || (due < today && r.chance(0.6));
      insert("onboarding_tasks", { emp_id: e.id, title, owner, due_date: due, done_at: done ? iso(due, "15:00") : null });
    }
  }

  insert("exit_requests", { emp_id: "EMP-1014", emp_name: byId["EMP-1014"].name, resignation_date: ago(38), requested_lwd: addDays(today, 22), reason: "Going back to university for a master's degree", notice_period_days: 60, it_clearance: "Pending", finance_clearance: "Pending", hr_clearance: "Approved", status: "Under Review" });

  // Documents with real files behind them
  const store = (emp, title, category, lines, date) => {
    const pdf = textPdf(title, lines);
    const id = crypto.randomUUID();
    fs.mkdirSync(config.uploadDir, { recursive: true });
    fs.writeFileSync(path.join(config.uploadDir, `${id}.pdf`), pdf, { mode: 0o600 });
    insert("files", { id, emp_id: emp || "EMP-1030", original_name: `${title}.pdf`, stored_name: `${id}.pdf`, mime: "application/pdf", size: pdf.length, sha256: sha256(pdf), purpose: "document", created_at: iso(date) });
    insert("documents", { emp_id: emp, title, category, file_size: `${Math.max(1, Math.round(pdf.length / 1024))} KB`, file_type: "PDF", upload_date: date, status: emp ? "Verified" : "Published", file_id: id });
  };
  store(null, "Employee handbook", "Company policy", ["Sample document", "", "Working hours are 9 am to 6 pm, Monday to Friday.", "Please tell your manager as early as you can if you will be away.", "Ask HR if anything here is unclear."], ago(200));
  store(null, "Leave policy", "Company policy", ["Sample document", "", "Casual leave: 12 days a year.", "Sick leave: 10 days a year.", "Earned leave: 15 days a year.", "Weekends and company holidays do not use up leave."], ago(200));
  for (const e of people.filter((p) => ["EMP-1010", "EMP-1011", "EMP-1012", "EMP-1019", "EMP-1070"].includes(p.id))) {
    store(e.id, "Employment contract", "Contract", ["Sample document", "", `Name: ${e.name}`, `Role: ${e.designation}`, `Start date: ${e.join_date}`], e.join_date);
    store(e.id, "Confidentiality agreement", "Contract", ["Sample document", "", `Signed by ${e.name} on ${e.join_date}.`], e.join_date);
  }

  const lastMonth = new Date(`${addMonths(today.slice(0, 7), -1)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  for (const e of people.filter((p) => p.employment_type !== "Contract")) insert("notifications", { emp_id: e.id, category: "Payroll", title: "Payslip ready", body: `Your ${lastMonth} payslip is ready.`, link: "/employee/payslips", created_at: iso(workday(ago(6))), read_at: r.chance(0.5) && e.id !== "EMP-1011" ? iso(ago(5)) : null });
  insert("notifications", { emp_id: "EMP-1011", category: "Growth", title: "Respect at work is due soon", body: "You have about three weeks to finish the course.", link: "/employee/learning", created_at: iso(ago(2)) });
  for (const [table, permission, title, link] of [["leaves", "Pending", "Leave request", "/admin/leave"], ["travel_requests", "Pending", "Travel request", "/admin/travel"]]) {
    for (const row of all(`SELECT t.emp_name, e.reports_to FROM ${table} t JOIN employees e ON e.id = t.emp_id WHERE t.status = ?`, permission)) insert("notifications", { emp_id: row.reports_to, category: "Approvals", title, body: `${row.emp_name} is waiting for an answer.`, link, created_at: iso(ago(1)) });
  }
}
