import { insert } from "../db/connection.js";

const HIDDEN = new Set(["password", "password_hash", "totp_secret", "backup_codes", "pan", "aadhaar", "uan", "esic", "bank_account"]);

const clean = (value) => (value === undefined || value === null ? null
  : JSON.stringify(value, (key, v) => (HIDDEN.has(key) && v ? "[hidden]" : v)));

// Records who did what. Call it in the same transaction as the change it describes.
export function audit(req, action, entity, entityId, before, after) {
  const { user } = req;
  insert("audit_logs", {
    at: new Date().toISOString(),
    actor_id: user?.emp_id, actor_name: user?.name, actor_roles: user?.roles.join(","), viewed_by: user?.viewed_by?.emp_id,
    action, entity, entity_id: entityId === undefined || entityId === null ? null : String(entityId),
    before_json: clean(before), after_json: clean(after),
    ip: req.ip, user_agent: (req.get("user-agent") || "").slice(0, 200),
  });
}
