import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const isProduction = env.NODE_ENV === "production";
const dataDir = env.DATA_DIR || path.join(here, "data");

// In production the signing key must come from the environment. For local use one
// is generated once and kept in server/data, which git ignores.
function jwtSecret() {
  if (env.JWT_SECRET) {
    if (env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
    return env.JWT_SECRET;
  }
  if (isProduction) throw new Error("Set JWT_SECRET before running in production");
  const file = path.join(dataDir, ".jwt-secret");
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
  fs.mkdirSync(dataDir, { recursive: true });
  const secret = crypto.randomBytes(48).toString("base64url");
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

export const config = {
  isProduction,
  // Demo mode fills the database with a sample company and allows one-click sign-in.
  demoMode: env.DEMO_MODE ? env.DEMO_MODE === "true" : !isProduction,
  port: Number(env.PORT) || 5001,
  host: env.HOST || "127.0.0.1", // only this computer, unless HOST says otherwise
  dbPath: env.DB_PATH || path.join(here, "nexa_hr.sqlite"),
  uploadDir: env.UPLOAD_DIR || path.join(here, "uploads"),
  backupDir: env.BACKUP_DIR || path.join(here, "backups"),
  corsOrigins: (env.CORS_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
  jwtSecret: jwtSecret(),
  sessionHours: Number(env.SESSION_HOURS) || 12,
  signInsPerMinute: Number(env.SIGN_INS_PER_MINUTE) || 20, // per address
  maxUploadBytes: 10 * 1024 * 1024,
  ollamaHost: env.OLLAMA_HOST || "http://127.0.0.1:11434",
  aiProvider: env.AI_PROVIDER || "ollama",
};
