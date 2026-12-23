import { config } from "../config.js";
import { all, get, run } from "../db/connection.js";
import { permissionsFor, can } from "../lib/access.js";
import { randomToken, signJwt, verifyJwt } from "../lib/crypto.js";
import { HttpError, forbidden } from "./errors.js";

const COOKIE = "nexa_session";

const cookieOptions = () => ({ httpOnly: true, sameSite: "strict", secure: config.isProduction, path: "/" });

export function startSession(req, res, userId, viewedBy = null) {
  const id = randomToken(24);
  const now = Date.now();
  // Looking at the app as someone else ends after an hour.
  const expires = new Date(now + (viewedBy ? 1 : config.sessionHours) * 3600000);
  run("INSERT INTO sessions (id, user_id, viewed_by, ip, user_agent, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id, userId, viewedBy, req.ip, (req.get("user-agent") || "").slice(0, 200), new Date(now).toISOString(), expires.toISOString());
  const token = signJwt({ sub: userId, sid: id, exp: Math.floor(expires.getTime() / 1000) }, config.jwtSecret);
  res.cookie(COOKIE, token, { ...cookieOptions(), expires });
}

export const endSession = (id) => run("UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL", new Date().toISOString(), id);
export const endAllSessions = (userId, exceptId = "") =>
  run("UPDATE sessions SET revoked_at = ? WHERE (user_id = ? OR viewed_by = ?) AND id <> ? AND revoked_at IS NULL", new Date().toISOString(), userId, userId, exceptId);
export const clearCookie = (res) => res.clearCookie(COOKIE, cookieOptions());

function readToken(req) {
  const bearer = /^Bearer (.+)$/.exec(req.get("authorization") || "")?.[1];
  if (bearer) return bearer;
  return (req.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
}

export function loadUser(userId) {
  const user = get(`
    SELECT u.id, u.emp_id, u.email, u.must_change_password, u.totp_enabled, e.name, e.designation, e.department, e.location, e.reports_to
    FROM users u JOIN employees e ON e.id = u.emp_id WHERE u.id = ? AND u.disabled = 0`, userId);
  if (!user) return null;
  user.roles = all("SELECT role_id FROM user_roles WHERE user_id = ?", userId).map((r) => r.role_id);
  user.permissions = permissionsFor(userId);
  return user;
}

// Paths someone may still use while they have to set a new password.
const PASSWORD_PATHS = new Set(["/api/auth/me", "/api/auth/logout", "/api/auth/change-password"]);

export function requireUser(req, res, next) {
  const claims = verifyJwt(readToken(req), config.jwtSecret);
  const session = claims && get("SELECT * FROM sessions WHERE id = ? AND revoked_at IS NULL AND expires_at > ?", claims.sid, new Date().toISOString());
  const user = session && loadUser(session.user_id);
  if (!user) return next(new HttpError(401, "Please sign in"));
  req.user = user;
  req.session = session;
  if (session.viewed_by) {
    user.viewed_by = loadUser(session.viewed_by);
    // The admin may have lost the right to do this since the session began.
    if (!user.viewed_by || !can(user.viewed_by, "users:view_as", "org")) return next(new HttpError(401, "Please sign in"));
    const leaving = ["/api/auth/view-as/stop", "/api/auth/logout"].includes(req.originalUrl.split("?")[0]);
    if (req.method !== "GET" && !leaving) return next(forbidden("You are viewing as someone else, so nothing can be changed"));
  }
  if (user.must_change_password && !session.viewed_by && !PASSWORD_PATHS.has(req.originalUrl.split("?")[0])) {
    return next(new HttpError(403, "Set a new password first"));
  }
  next();
}

export const allow = (permission, scope = "self") => (req, res, next) => next(can(req.user, permission, scope) ? undefined : forbidden());
