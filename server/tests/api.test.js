import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { startServer } from "./setup.js";

let app;
let as; // signed-in callers by role
before(async () => {
  app = await startServer();
  const ids = { admin: "EMP-1001", hr: "EMP-1030", payroll: "EMP-1034", manager: "EMP-1010", employee: "EMP-1011", recruiter: "EMP-1032", finance: "EMP-1040", it: "EMP-1013", auditor: "EMP-1048", contractor: "EMP-1070" };
  as = {};
  for (const [role, id] of Object.entries(ids)) as[role] = await app.signIn(id);
});
after(() => app.stop());
const ok = (res, status = 200) => assert.equal(res.status, status, JSON.stringify(res.body).slice(0, 300));
const audited = (action) => app.db.prepare("SELECT * FROM audit_logs WHERE action = ? ORDER BY id DESC LIMIT 1").get(action);

describe("signing in", () => {
  it("works with a password for every demo role", async () => {
    const list = (await app.client()("GET", "/api/auth/demo-accounts")).body;
    assert.equal(list.length, 10);
    for (const a of list) {
      const call = app.client();
      ok(await call("POST", "/api/auth/login", { email: a.email, password: "NexaDemo2026" }));
      const me = await call("GET", "/api/auth/me");
      assert.ok(me.body.user.roles.includes(a.role), a.role);
    }
  });
  it("needs a session for everything else", async () => {
    for (const url of ["/api/employees", "/api/payroll/runs", "/api/leaves", "/api/files/x", "/api/audit", "/api/settings"]) ok(await app.client()("GET", url), 401);
  });
  it("gives the same answer for a wrong password and an unknown email", async () => {
    const a = await app.client()("POST", "/api/auth/login", { email: "kavya.patel@company.com", password: "wrong-password" });
    const b = await app.client()("POST", "/api/auth/login", { email: "nobody@company.com", password: "wrong-password" });
    assert.deepEqual([a.status, a.body.message], [b.status, b.body.message]);
    ok(a, 401);
  });
  it("locks an account after five wrong passwords", async () => {
    const call = app.client();
    const login = (password) => call("POST", "/api/auth/login", { email: "tara.singh@company.com", password });
    for (let i = 0; i < 5; i += 1) ok(await login("wrong-password"), 401);
    ok(await login("NexaDemo2026"), 423);
    assert.ok(audited("ACCOUNT_LOCKED"));
  });
  it("ends the session on sign-out and on a password change elsewhere", async () => {
    app.db.exec("UPDATE users SET locked_until = NULL");
    const one = await app.signIn("EMP-1048");
    const two = await app.signIn("EMP-1048");
    ok(await one("POST", "/api/auth/change-password", { current_password: "NexaDemo2026", new_password: "Another2026pass" }));
    ok(await one("GET", "/api/auth/me"));
    ok(await two("GET", "/api/auth/me"), 401);
    ok(await one("POST", "/api/auth/change-password", { current_password: "Another2026pass", new_password: "NexaDemo2026" }));
    ok(await one("POST", "/api/auth/logout"));
    ok(await one("GET", "/api/auth/me"), 401);
    as.auditor = await app.signIn("EMP-1048");
  });
  it("blocks requests forged by another website", async () => ok(await as.employee("POST", "/api/attendance/punch-in", undefined, { "X-Requested-With": "" }), 403));
  it("uses an http-only, same-site cookie", async () => {
    const res = await app.client()("POST", "/api/auth/demo-login", { emp_id: "EMP-1070" });
    assert.match(res.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  });
});

describe("who can see and do what", () => {
  it("stops a manager using admin and payroll endpoints", async () => {
    for (const [m, u, b] of [["GET", "/api/payroll/runs"], ["GET", "/api/payroll/runs/2026-10"], ["POST", "/api/payroll/runs/2026-12"], ["POST", "/api/employees", {}], ["DELETE", "/api/employees/EMP-1012"], ["GET", "/api/audit"], ["PUT", "/api/settings", { company_name: "x" }], ["GET", "/api/roles"], ["GET", "/api/analytics"], ["GET", "/api/recruitment"]]) ok(await as.manager(m, u, b), 403);
  });
  it("stops an employee reading anyone else's pay", async () => {
    ok(await as.employee("GET", "/api/employees/EMP-1010/compensation"), 403);
    ok(await as.employee("GET", "/api/employees/EMP-1011/compensation"));
    const other = app.db.prepare("SELECT number FROM payslips WHERE emp_id = 'EMP-1012' LIMIT 1").get().number;
    ok(await as.employee("GET", `/api/payroll/payslips/${other}`), 403);
    const list = (await as.employee("GET", "/api/employees")).body;
    assert.deepEqual(list.filter((e) => "salary" in e).map((e) => e.id), ["EMP-1011"]);
    ok(await as.manager("GET", "/api/employees/EMP-1011/compensation"), 403);
  });
  it("keeps personal details to the person and HR", async () => {
    ok(await as.employee("GET", "/api/employees/EMP-1012/personal"), 403);
    ok(await as.employee("POST", "/api/employees/EMP-1012/reveal", { field: "pan" }), 403);
    const mine = (await as.employee("GET", "/api/employees/EMP-1011/personal")).body;
    for (const key of ["pan", "aadhaar", "uan", "bank_account"]) assert.match(mine[key], /^XXXX-XXXX-/);
  });
  it("records every reveal", async () => {
    const res = await as.hr("POST", "/api/employees/EMP-1012/reveal", { field: "aadhaar" });
    ok(res);
    assert.match(res.body.value, /^0000\d{8}$/);
    const row = audited("PII_REVEALED");
    assert.deepEqual([row.actor_id, row.entity_id, row.after_json], ["EMP-1030", "EMP-1012", '{"field":"aadhaar"}']);
  });
  it("gives a manager only their own team", async () => {
    const rows = (await as.manager("GET", "/api/leaves?view=team")).body;
    assert.ok(rows.length && rows.every((r) => r.department === "Engineering"));
    ok(await as.manager("GET", "/api/attendance/month?emp_id=EMP-1021"), 403);
    const mine = (await as.employee("GET", "/api/leaves?view=team")).body;
    assert.ok(mine.every((r) => r.emp_id === "EMP-1011"));
  });
  it("keeps the auditor read-only", async () => {
    ok(await as.auditor("GET", "/api/audit"));
    ok(await as.auditor("GET", "/api/payroll/runs"));
    ok(await as.auditor("POST", "/api/payroll/runs/2026-12"), 403);
    ok(await as.auditor("POST", "/api/employees", {}), 403);
  });
  it("keeps contractors out of leave and pay", async () => {
    ok(await as.contractor("GET", "/api/leaves"), 403);
    ok(await as.contractor("GET", "/api/payroll/payslips"), 403);
    ok(await as.contractor("GET", "/api/attendance/summary"));
  });
  it("lets a super admin look as someone else without changing anything", async () => {
    const admin = await app.signIn("EMP-1001");
    ok(await admin("POST", "/api/auth/view-as", { emp_id: "EMP-1012" }));
    const me = (await admin("GET", "/api/auth/me")).body.user;
    assert.deepEqual([me.id, me.viewed_by.id], ["EMP-1012", "EMP-1001"]);
    ok(await admin("POST", "/api/attendance/punch-in"), 403);
    ok(await admin("GET", "/api/audit"), 403);
    ok(await admin("POST", "/api/auth/view-as/stop"));
    assert.equal((await admin("GET", "/api/auth/me")).body.user.id, "EMP-1001");
    ok(await as.hr("POST", "/api/auth/view-as", { emp_id: "EMP-1012" }), 403);
  });
});

describe("employees", () => {
  it("saves an unchanged employee without losing anything", async () => {
    const before = (await as.hr("GET", "/api/employees/EMP-1060")).body;
    ok(await as.hr("PUT", "/api/employees/EMP-1060", { name: before.name, email: before.email, department: before.department, designation: before.designation, location: before.location, phone: before.phone, reports_to: before.reports_to }));
    assert.deepEqual((await as.hr("GET", "/api/employees/EMP-1060")).body, before);
  });
  it("creates someone who has to choose their own password", async () => {
    const res = await as.hr("POST", "/api/employees", { name: "Test Person", email: "test.person@company.com", department: "HR", designation: "Analyst", location: "Pune", reports_to: "EMP-1030" });
    ok(res, 201);
    const call = app.client();
    ok(await call("POST", "/api/auth/login", { email: "test.person@company.com", password: res.body.temporary_password }));
    ok(await call("GET", "/api/employees"), 403);
    ok(await call("POST", "/api/auth/change-password", { current_password: res.body.temporary_password, new_password: "MyOwnPass2026" }));
    ok(await call("GET", "/api/employees"));
    ok(await as.hr("DELETE", `/api/employees/${res.body.employee.id}`));
    ok(await call("GET", "/api/employees"), 401);
  });
  it("refuses reporting loops, unknown departments and pay changes by HR", async () => {
    ok(await as.hr("PUT", "/api/employees/EMP-1010", { reports_to: "EMP-1011" }), 400);
    ok(await as.hr("PUT", "/api/employees/EMP-1012", { department: "Nowhere" }), 400);
    ok(await as.hr("PUT", "/api/employees/EMP-1012", { salary: 999999 }), 403);
    ok(await as.hr("DELETE", "/api/employees/EMP-1010"), 400);
  });
});

describe("leave and attendance", () => {
  const ask = (body) => as.employee("POST", "/api/leaves", { type: "Casual Leave", reason: "Test", ...body });
  it("checks the dates", async () => {
    ok(await ask({ start_date: "2027-06-09", end_date: "2027-06-08" }), 400);
    ok(await ask({ start_date: "2027-06-05", end_date: "2027-06-06" }), 400); // a weekend
    ok(await ask({ start_date: "2027-02-30", end_date: "2027-03-01" }), 400);
    ok(await ask({ start_date: "2027-06-01", end_date: "2027-06-30" }), 400); // more than the balance
  });
  it("goes from request to approval, once", async () => {
    const res = await ask({ start_date: "2027-06-10", end_date: "2027-06-15" });
    ok(res, 201);
    assert.equal(res.body.days, 4); // Thursday to Tuesday, without the weekend
    ok(await ask({ start_date: "2027-06-11", end_date: "2027-06-11" }), 400); // overlaps
    const url = `/api/leaves/${res.body.id}/status`;
    ok(await as.employee("PUT", url, { status: "Approved" }), 403);
    ok(await as.manager("PUT", url, { status: "Approved" }));
    ok(await as.manager("PUT", url, { status: "Rejected" }), 409);
    const bell = (await as.employee("GET", "/api/notifications")).body;
    assert.equal(bell.items[0].title, "Leave approved");
  });
  it("won't let a manager approve their own request", async () => {
    const res = await as.manager("POST", "/api/leaves", { type: "Casual Leave", reason: "Test", start_date: "2027-07-05", end_date: "2027-07-05" });
    ok(res, 201);
    ok(await as.manager("PUT", `/api/leaves/${res.body.id}/status`, { status: "Approved" }), 403);
  });
  it("punches for the signed-in person only", async () => {
    const first = await as.employee("POST", "/api/attendance/punch-in", { emp_id: "EMP-1012" });
    ok(first, 201);
    assert.equal(app.db.prepare("SELECT emp_id FROM attendance ORDER BY id DESC LIMIT 1").get().emp_id, "EMP-1011");
    ok(await as.employee("POST", "/api/attendance/punch-in"), 409);
    ok(await as.employee("POST", "/api/attendance/punch-out"));
    ok(await as.employee("POST", "/api/attendance/punch-out"), 409);
  });
});

describe("payroll", () => {
  it("has twelve finished months that add up", async () => {
    const { runs } = (await as.payroll("GET", "/api/payroll/runs")).body;
    assert.equal(runs.length, 12);
    for (const run of runs) {
      const { slips } = (await as.payroll("GET", `/api/payroll/runs/${run.month}`)).body;
      assert.equal(slips.reduce((s, p) => s + p.net, 0), run.net);
      assert.equal(slips.length, run.employees);
      for (const p of slips) assert.ok(p.net > 0 && p.net === p.gross - p.totalDeductions, `${p.number}`);
    }
  });
  it("finalises only the next month, once, and notifies people", async () => {
    const { next, runs } = (await as.payroll("GET", "/api/payroll/runs")).body;
    ok(await as.payroll("POST", `/api/payroll/runs/${runs[0].month}`), 409);
    ok(await as.payroll("POST", "/api/payroll/runs/2030-01"), 400);
    ok(await as.payroll("POST", `/api/payroll/runs/${next}`), 201);
    assert.equal((await as.employee("GET", "/api/payroll/payslips")).body[0].month, next);
  });
  it("can't change a payslip or the activity log afterwards", () => {
    assert.throws(() => app.db.exec("UPDATE payslips SET net = 1"), /final/);
    assert.throws(() => app.db.exec("DELETE FROM payslips"), /final/);
    assert.throws(() => app.db.exec("UPDATE audit_logs SET action = 'x'"), /append-only/);
    assert.throws(() => app.db.exec("DELETE FROM audit_logs"), /append-only/);
  });
  it("exports a register", async () => {
    const res = await as.payroll("GET", "/api/payroll/runs/2026-10/export");
    ok(res);
    assert.ok(res.body.split("\r\n").length > 55);
  });
});

describe("files", () => {
  const upload = (who, name, body) => who("POST", `/api/files?name=${encodeURIComponent(name)}&purpose=document`, body);
  it("keeps real PDFs and refuses anything pretending to be one", async () => {
    ok(await upload(as.employee, "bad.pdf", Buffer.from("<script>alert(1)</script>")), 400);
    const res = await upload(as.employee, "../../etc/my file.pdf", Buffer.from("%PDF-1.4 test"));
    ok(res, 201);
    assert.equal(res.body.name, "my file.pdf");
    ok(await as.employee("GET", `/api/files/${res.body.id}`));
    ok(await as.manager("GET", `/api/files/${res.body.id}`), 403);
    ok(await as.employee("POST", "/api/documents", { title: "Mine", category: "Personal", file_id: res.body.id }), 201);
    ok(await as.manager("POST", "/api/documents", { title: "Not mine", category: "Personal", file_id: res.body.id }), 400);
  });
  it("shares company policies with everyone", async () => {
    const docs = (await as.contractor("GET", "/api/documents")).body;
    const policy = docs.find((d) => !d.emp_id);
    ok(await as.contractor("GET", `/api/files/${policy.file_id}`));
  });
});

describe("requests and the rest", () => {
  it("checks expense claims", async () => {
    const claim = { title: "Taxi", category: "Travel & Fuel", amount: 500, date: "2026-12-01" };
    ok(await as.employee("POST", "/api/expenses", { ...claim, amount: -5 }), 400);
    ok(await as.employee("POST", "/api/expenses", { ...claim, date: "2099-01-01" }), 400);
    const res = await as.employee("POST", "/api/expenses", { ...claim, emp_id: "EMP-1001", status: "Approved" });
    ok(res, 201);
    assert.deepEqual([res.body.emp_id, res.body.status], ["EMP-1011", "Pending"]);
    ok(await as.finance("PUT", `/api/expenses/${res.body.id}/status`, { status: "Approved" }));
  });
  it("lets IT, finance and HR clear only their own part of an exit", async () => {
    const id = (await as.hr("GET", "/api/exit?view=team")).body[0].id;
    ok(await as.it("PUT", `/api/exit/${id}/clearance`, { department: "hr" }), 403);
    ok(await as.it("PUT", `/api/exit/${id}/clearance`, { department: "it" }));
    ok(await as.finance("PUT", `/api/exit/${id}/clearance`, { department: "finance" }));
    assert.equal((await as.it("GET", "/api/exit?view=team")).body[0].reason, null);
    assert.equal((await as.hr("GET", "/api/exit?view=team")).body[0].status, "Cleared");
  });
  it("answers every page's requests for every role without a server error", async () => {
    const urls = ["/api/dashboard/me", "/api/dashboard/team", "/api/notifications", "/api/settings", "/api/analytics", "/api/audit?search=SIGN", "/api/audit/export", "/api/departments", "/api/locations", "/api/roles",
      "/api/attendance/today", "/api/attendance/month", "/api/leaves/balances", "/api/leaves/out", "/api/payroll/salary", "/api/payroll/payslips", "/api/timesheets?view=team", "/api/expenses?view=team", "/api/travel?view=team",
      "/api/recruitment", "/api/onboarding?view=team", "/api/performance?view=team", "/api/goals?view=team", "/api/trainings", "/api/exit?view=team", "/api/announcements", "/api/kudos", "/api/hr-requests?view=team", "/api/holidays",
      "/api/shifts", "/api/shifts/roster?view=team", "/api/wellness", "/api/wellness/suggestions", "/api/documents", "/api/system/export-csv", "/api/employees/EMP-1011/history", "/api/employees/EMP-1011/access", "/api/auth/sessions"];
    for (const [role, call] of Object.entries(as)) for (const url of urls) {
      const res = await call("GET", url);
      assert.ok([200, 403].includes(res.status), `${role} ${url} ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      if (role === "admin") ok(res);
    }
  });
  it("says so when the AI model isn't running, and hides unknown addresses", async () => {
    const id = (await as.manager("GET", "/api/performance?view=team")).body[0].id;
    ok(await as.manager("POST", "/api/ai/review", { id }), 503);
    ok(await as.employee("POST", "/api/ai/review", { id }), 404);
    ok(await as.employee("GET", "/api/nothing-here"), 404);
  });
});
