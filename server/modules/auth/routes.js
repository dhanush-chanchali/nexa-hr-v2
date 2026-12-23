import { Router } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { all, get, run, tx, update } from "../../db/connection.js";
import { audit } from "../../lib/audit.js";
import { hashPassword, newTotpSecret, randomToken, sha256, verifyPassword, verifyTotp } from "../../lib/crypto.js";
import { sendEmail } from "../../lib/notify.js";
import { email, password, text } from "../../lib/schemas.js";
import { allow, clearCookie, endAllSessions, endSession, loadUser, requireUser, startSession } from "../../middleware/auth.js";
import { HttpError, badRequest, forbidden, notFound, parse } from "../../middleware/errors.js";
import { rateLimit } from "../../middleware/security.js";
import { DEMO_ACCOUNTS } from "../../db/seed/accounts.js";

export const router = Router();
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const WRONG = "That email or password isn't right";
const DUMMY_HASH = hashPassword("no such user"); // so an unknown email takes as long as a wrong password

const signInLimit = rateLimit({ windowMs: 60000, max: config.signInsPerMinute, message: "Too many sign-in attempts. Try again in a minute." });

function profile(user, session) {
  return {
    id: user.emp_id, name: user.name, email: user.email, designation: user.designation, department: user.department,
    location: user.location, roles: user.roles, permissions: user.permissions,
    manager: user.reports_to ? get("SELECT id, name, email, designation, location FROM employees WHERE id = ?", user.reports_to) : null,
    two_factor: !!user.totp_enabled, must_change_password: !!user.must_change_password,
    viewed_by: user.viewed_by ? { id: user.viewed_by.emp_id, name: user.viewed_by.name } : null,
    session_expires: session.expires_at,
  };
}

function finishSignIn(req, res, account) {
  const at = new Date().toISOString();
  req.user = loadUser(account.id);
  tx(() => {
    update("users", { failed_attempts: 0, locked_until: null, last_login_at: at }, "id = ?", account.id);
    startSession(req, res, account.id);
    audit(req, "SIGN_IN", "session", account.emp_id);
  });
  res.json({ user: profile(req.user, { expires_at: null }) });
}

// Accepts an authenticator code, or one of the backup codes, which then stops working.
function checkSecondFactor(account, code) {
  const step = verifyTotp(account.totp_secret, code, account.totp_last_step);
  if (step !== null) {
    update("users", { totp_last_step: step }, "id = ?", account.id);
    return true;
  }
  const codes = JSON.parse(account.backup_codes || "[]");
  const used = codes.indexOf(sha256(String(code).trim().toLowerCase()));
  if (used < 0) return false;
  codes.splice(used, 1);
  update("users", { backup_codes: JSON.stringify(codes) }, "id = ?", account.id);
  return true;
}

function recordFailure(req, account) {
  const attempts = account.failed_attempts + 1;
  const locked = attempts >= MAX_ATTEMPTS;
  tx(() => {
    update("users", { failed_attempts: locked ? 0 : attempts, locked_until: locked ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null }, "id = ?", account.id);
    audit(req, locked ? "ACCOUNT_LOCKED" : "SIGN_IN_FAILED", "session", account.emp_id);
  });
}

router.post("/login", signInLimit, (req, res) => {
  const body = parse(z.object({ email, password: z.string({ error: "is required" }).min(1, "is required").max(128, "is too long"), code: z.string().max(40).optional() }), req.body);
  const account = get("SELECT * FROM users WHERE email = ? AND disabled = 0", body.email);
  const locked = account?.locked_until && account.locked_until > new Date().toISOString();
  const ok = verifyPassword(body.password, account?.password_hash || DUMMY_HASH);
  if (!account) throw new HttpError(401, WRONG);
  if (locked) throw new HttpError(423, `Too many wrong attempts. Try again in ${LOCK_MINUTES} minutes or reset your password.`);
  if (!ok) {
    recordFailure(req, account);
    throw new HttpError(401, WRONG);
  }
  if (account.totp_enabled) {
    if (!body.code) return res.json({ needs_code: true });
    if (!checkSecondFactor(account, body.code)) {
      recordFailure(req, account);
      throw new HttpError(401, "That code isn't right");
    }
  }
  finishSignIn(req, res, account);
});

// One-click sign-in for the sample company. These routes don't exist outside demo mode.
if (config.demoMode) {
  router.get("/demo-accounts", (req, res) => {
    res.json(DEMO_ACCOUNTS.map(({ empId, role, blurb }) => {
      const e = get("SELECT e.name, u.email FROM employees e JOIN users u ON u.emp_id = e.id WHERE e.id = ?", empId);
      return e && { emp_id: empId, role, blurb, name: e.name, email: e.email };
    }).filter(Boolean));
  });
  router.post("/demo-login", signInLimit, (req, res) => {
    const { emp_id } = parse(z.object({ emp_id: text(20) }), req.body);
    if (!DEMO_ACCOUNTS.some((a) => a.empId === emp_id)) throw forbidden();
    const account = get("SELECT * FROM users WHERE emp_id = ? AND disabled = 0", emp_id);
    if (!account) throw notFound("That demo account isn't available");
    if (account.totp_enabled) throw forbidden("This account uses two-step sign-in. Sign in with its password.");
    finishSignIn(req, res, account);
  });
}

router.post("/forgot-password", rateLimit({ windowMs: 15 * 60000, max: 5, message: "Too many reset requests. Try again later." }), (req, res) => {
  const body = parse(z.object({ email }), req.body);
  const account = get("SELECT * FROM users WHERE email = ? AND disabled = 0", body.email);
  if (account) {
    const token = randomToken();
    tx(() => {
      run("DELETE FROM password_resets WHERE user_id = ?", account.id);
      run("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)", sha256(token), account.id, new Date(Date.now() + 30 * 60000).toISOString());
      // The outbox can be read by admins, so it never holds the working link.
      sendEmail(account.email, "Reset your Nexa HR password", "A password reset link was requested. It works once, for 30 minutes.");
    });
    if (!config.isProduction) console.log(`Password reset for ${account.email}: open the app at #/reset/${token}`);
  }
  res.json({ message: "If that email has an account, a reset link is on its way." });
});

router.post("/reset-password", signInLimit, (req, res) => {
  const body = parse(z.object({ token: text(100), password }), req.body);
  const reset = get("SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?", sha256(body.token), new Date().toISOString());
  if (!reset) throw badRequest("This reset link has expired or was already used. Ask for a new one.");
  const account = get("SELECT * FROM users WHERE id = ? AND disabled = 0", reset.user_id);
  if (!account) throw badRequest("This account is not active");
  tx(() => {
    run("UPDATE password_resets SET used_at = ? WHERE token_hash = ?", new Date().toISOString(), reset.token_hash);
    update("users", { password_hash: hashPassword(body.password), failed_attempts: 0, locked_until: null, must_change_password: 0 }, "id = ?", account.id);
    endAllSessions(account.id);
    audit(req, "PASSWORD_RESET", "user", account.emp_id);
  });
  res.json({ message: "Password changed. You can sign in now." });
});

router.use(requireUser);

router.get("/me", (req, res) => res.json({ user: profile(req.user, req.session) }));

router.post("/logout", (req, res) => {
  tx(() => {
    endSession(req.session.id);
    audit(req, "SIGN_OUT", "session", req.user.emp_id);
  });
  clearCookie(res);
  res.json({ message: "Signed out" });
});

router.post("/change-password", signInLimit, (req, res) => {
  const body = parse(z.object({ current_password: text(128), new_password: password }), req.body);
  const account = get("SELECT * FROM users WHERE id = ?", req.user.id);
  if (!verifyPassword(body.current_password, account.password_hash)) throw badRequest("Your current password isn't right", { current_password: "isn't right" });
  if (body.current_password === body.new_password) throw badRequest("Choose a password you haven't been using", { new_password: "is the same as before" });
  tx(() => {
    update("users", { password_hash: hashPassword(body.new_password), must_change_password: 0 }, "id = ?", account.id);
    endAllSessions(account.id, req.session.id);
    audit(req, "PASSWORD_CHANGED", "user", req.user.emp_id);
  });
  res.json({ message: "Password changed. Other devices were signed out." });
});

// Two-step sign-in: ask for a key, then prove the app works by entering a code.
router.post("/two-factor/start", (req, res) => {
  if (req.user.totp_enabled) throw badRequest("Two-step sign-in is already on");
  const secret = newTotpSecret();
  update("users", { totp_secret: secret, totp_last_step: null }, "id = ?", req.user.id);
  res.json({ secret, uri: `otpauth://totp/Nexa%20HR:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=Nexa%20HR` });
});

router.post("/two-factor/confirm", signInLimit, (req, res) => {
  const { code } = parse(z.object({ code: text(10) }), req.body);
  const account = get("SELECT * FROM users WHERE id = ?", req.user.id);
  if (account.totp_enabled || !account.totp_secret) throw badRequest("Start two-step setup first");
  const step = verifyTotp(account.totp_secret, code);
  if (step === null) throw badRequest("That code isn't right. Check your phone's clock and try the next one.");
  const codes = Array.from({ length: 8 }, () => randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, "x"));
  tx(() => {
    update("users", { totp_enabled: 1, totp_last_step: step, backup_codes: JSON.stringify(codes.map(sha256)) }, "id = ?", account.id);
    audit(req, "TWO_FACTOR_ON", "user", req.user.emp_id);
  });
  res.json({ backup_codes: codes });
});

router.post("/two-factor/off", signInLimit, (req, res) => {
  const body = parse(z.object({ password: text(128) }), req.body);
  if (!verifyPassword(body.password, get("SELECT password_hash FROM users WHERE id = ?", req.user.id).password_hash)) throw badRequest("That password isn't right");
  tx(() => {
    update("users", { totp_enabled: 0, totp_secret: null, backup_codes: null, totp_last_step: null }, "id = ?", req.user.id);
    audit(req, "TWO_FACTOR_OFF", "user", req.user.emp_id);
  });
  res.json({ message: "Two-step sign-in is off" });
});

router.post("/view-as", allow("users:view_as", "org"), (req, res) => {
  const { emp_id } = parse(z.object({ emp_id: text(20) }), req.body);
  const target = get("SELECT id FROM users WHERE emp_id = ? AND disabled = 0", emp_id);
  if (!target || emp_id === req.user.emp_id) throw badRequest("Pick someone else who has an active account");
  tx(() => {
    audit(req, "VIEW_AS_START", "user", emp_id);
    endSession(req.session.id);
    startSession(req, res, target.id, req.user.id);
  });
  res.json({ message: "Viewing" });
});

router.post("/view-as/stop", (req, res) => {
  if (!req.session.viewed_by) throw badRequest("You aren't viewing as someone else");
  tx(() => {
    audit(req, "VIEW_AS_STOP", "user", req.user.emp_id);
    endSession(req.session.id);
    startSession(req, res, req.session.viewed_by);
  });
  res.json({ message: "Back to your own account" });
});

router.get("/sessions", (req, res) => res.json(all(`
  SELECT created_at, ip, user_agent, id = ? AS current FROM sessions
  WHERE user_id = ? AND viewed_by IS NULL AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC`, req.session.id, req.user.id, new Date().toISOString())));
