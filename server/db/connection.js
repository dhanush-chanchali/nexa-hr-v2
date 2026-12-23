import { DatabaseSync } from "node:sqlite";
import { config } from "../config.js";

export const db = new DatabaseSync(config.dbPath);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

const cache = new Map();
function prepare(sql) {
  if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
  return cache.get(sql);
}

export const all = (sql, ...params) => prepare(sql).all(...params);
export const get = (sql, ...params) => prepare(sql).get(...params);
export const run = (sql, ...params) => prepare(sql).run(...params);

let depth = 0;
// All or nothing. Nested calls join the outer transaction.
export function tx(fn) {
  if (depth > 0) return fn();
  db.exec("BEGIN IMMEDIATE");
  depth += 1;
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  } finally {
    depth -= 1;
  }
}

// insert("table", { column: value }) -> new row id. Column names always come from our own code.
export function insert(table, row) {
  const cols = Object.keys(row);
  const sql = `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`;
  return Number(run(sql, ...cols.map((c) => row[c] ?? null)).lastInsertRowid);
}

export function update(table, changes, where, ...params) {
  const cols = Object.keys(changes);
  if (!cols.length) return 0;
  const sql = `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE ${where}`;
  return Number(run(sql, ...cols.map((c) => changes[c] ?? null), ...params).changes);
}
