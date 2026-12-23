// A real (non-demo) installation, and an upgrade of a database from the first version.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, it } from "node:test";
import { fileURLToPath } from "node:url";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexa-install-"));
const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), "../db/cli.js");
const run = (name, env = {}) => execFileSync(process.execPath, ["--no-warnings", cli], { encoding: "utf8", env: { ...process.env, DB_PATH: path.join(dir, name), DATA_DIR: dir, UPLOAD_DIR: path.join(dir, "up"), BACKUP_DIR: path.join(dir, "bk"), JWT_SECRET: "x".repeat(40), ...env } });
after(() => fs.rmSync(dir, { recursive: true, force: true }));

it("starts a real company with one administrator and no sample data", () => {
  const out = run("real.sqlite", { NODE_ENV: "production", ADMIN_EMAIL: "Owner@Firm.example", ADMIN_PASSWORD: "FirstPass2026" });
  assert.match(out, /owner@firm\.example/);
  assert.doesNotMatch(out, /FirstPass2026/);
  const db = new DatabaseSync(path.join(dir, "real.sqlite"));
  const n = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  assert.deepEqual([n("employees"), n("users"), n("payslips"), n("leaves"), n("holidays")], [1, 1, 0, 0, 0]);
  assert.equal(db.prepare("SELECT must_change_password AS m FROM users").get().m, 1);
  db.close();
});

it("won't run in production without a signing key", () => {
  assert.throws(() => run("x.sqlite", { NODE_ENV: "production", JWT_SECRET: "", }), /JWT_SECRET/);
});

it("upgrades an old database and keeps real punches", async () => {
  const file = path.join(dir, "old.sqlite");
  const { up } = await import("../db/migrations/001_baseline.js");
  const db = new DatabaseSync(file);
  up(db);
  db.exec(`INSERT INTO employees (id, name, email, department, designation, location, salary) VALUES
      ('EMP-1011', 'Ashish', 'ashish@company.com', 'Engineering', 'Senior Software Engineer', 'Hyderabad', 95000),
      ('EMP-1051', 'Tanvi Joshi', 'tanvi.joshi@company.com', 'Marketing', 'Content & Growth Lead', 'Bangalore', 78000);
    INSERT INTO attendance (emp_id, date, punch_in, punch_in_at, notes) VALUES ('EMP-1011', '2026-12-23', '03:48:00 pm', '2026-12-23T10:18:00.560Z', 'Punch-in recorded via web portal');
    INSERT INTO shifts (name, start_time, end_time) VALUES ('Late', '02:00 PM', '12:30 AM')`);
  db.close();
  assert.match(run("old.sqlite", { NODE_ENV: "" }), /Backup saved/);
  assert.match(run("old.sqlite", { NODE_ENV: "" }), /Nothing to migrate/);
  const now = new DatabaseSync(file);
  assert.equal(now.prepare("SELECT punch_in_at AS t FROM attendance WHERE emp_id = 'EMP-1011' AND date = '2026-12-23' AND notes LIKE 'Punch-in recorded%'").get().t, "2026-12-23T10:18:00.560Z");
  assert.equal(now.prepare("SELECT name FROM employees WHERE id = 'EMP-1015'").get().name, "Tanvi Joshi");
  const shift = now.prepare("SELECT start_time, end_time FROM shifts WHERE name = 'Late'").get();
  assert.deepEqual([shift.start_time, shift.end_time], ["14:00", "00:30"]);
  assert.equal(now.prepare("PRAGMA foreign_key_check").all().length, 0);
  now.close();
});
