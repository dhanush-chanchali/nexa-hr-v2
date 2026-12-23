import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { config } from "../config.js";
import { all, db, get, run, tx } from "./connection.js";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");

function backup() {
  const hasData = get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'employees'");
  if (!hasData || config.dbPath === ":memory:") return null;
  fs.mkdirSync(config.backupDir, { recursive: true });
  const file = path.join(config.backupDir, `before-migration-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`);
  db.prepare("VACUUM INTO ?").run(file);
  return file;
}

// Runs every migration that hasn't run yet, in order. An existing database is copied first.
export async function migrate({ log = () => {} } = {}) {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
  const done = new Set(all("SELECT id FROM schema_migrations").map((r) => r.id));
  const pending = fs.readdirSync(dir).filter((f) => f.endsWith(".js")).sort().filter((f) => !done.has(f));
  if (!pending.length) return [];
  const saved = backup();
  if (saved) log(`Backup saved: ${saved}`);
  for (const file of pending) {
    const { up } = await import(pathToFileURL(path.join(dir, file)).href);
    tx(() => {
      up(db);
      run("INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)", file, new Date().toISOString());
    });
    log(`Applied ${file}`);
  }
  return pending;
}
