// Starts the real API on a free port with its own temporary database.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexa-test-"));
Object.assign(process.env, { DB_PATH: path.join(dir, "test.sqlite"), UPLOAD_DIR: path.join(dir, "uploads"), BACKUP_DIR: path.join(dir, "backups"), DATA_DIR: dir, JWT_SECRET: "test-only-secret-that-is-long-enough-123", OLLAMA_HOST: "http://127.0.0.1:9", SIGN_INS_PER_MINUTE: "500" });

export async function startServer() {
  const { migrate } = await import("../db/migrate.js");
  const { seedIfNeeded } = await import("../db/seed/index.js");
  const { createApp } = await import("../app.js");
  const { db } = await import("../db/connection.js");
  await migrate();
  await seedIfNeeded();
  const server = await new Promise((resolve) => {
    const s = createApp().listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  // client() -> call(method, path, body) that keeps its own cookie
  const client = () => {
    let cookie = "";
    return async (method, url, body, headers = {}) => {
      const raw = Buffer.isBuffer(body);
      const res = await fetch(base + url, { method, headers: { "X-Requested-With": "nexa-hr", cookie, ...(body && !raw ? { "Content-Type": "application/json" } : {}), ...headers }, body: raw ? body : body && JSON.stringify(body) });
      const set = res.headers.get("set-cookie");
      if (set) cookie = set.split(";")[0];
      const type = res.headers.get("content-type") || "";
      return { status: res.status, headers: res.headers, body: type.includes("json") ? await res.json() : await res.text() };
    };
  };
  const signIn = async (empId) => {
    const call = client();
    const res = await call("POST", "/api/auth/demo-login", { emp_id: empId });
    if (res.status !== 200) throw new Error(`demo sign-in ${empId}: ${res.status} ${JSON.stringify(res.body)}`);
    call.user = res.body.user;
    return call;
  };
  const stop = () => {
    server.closeAllConnections();
    server.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { client, signIn, stop, db };
}
