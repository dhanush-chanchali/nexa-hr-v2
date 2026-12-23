import crypto from "node:crypto";

// ── Passwords: scrypt with a random salt per user, stored as "scrypt$salt$hash" ──
const SCRYPT = { N: 16384, r: 8, p: 1 };

export function hashPassword(password, salt = crypto.randomBytes(16)) {
  return `scrypt$${salt.toString("base64url")}$${crypto.scryptSync(password.normalize("NFKC"), salt, 64, SCRYPT).toString("base64url")}`;
}

export function verifyPassword(password, stored) {
  const [, salt, hash] = stored.split("$");
  const expected = Buffer.from(hash, "base64url");
  const actual = crypto.scryptSync(password.normalize("NFKC"), Buffer.from(salt, "base64url"), 64, SCRYPT);
  return crypto.timingSafeEqual(actual, expected);
}

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

export function safeEqual(a, b) {
  return crypto.timingSafeEqual(Buffer.from(sha256(String(a))), Buffer.from(sha256(String(b))));
}

// A temporary password that is easy to read out: no 0/O or 1/l.
export function temporaryPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz";
  const pick = (set, n) => Array.from({ length: n }, () => set[crypto.randomInt(set.length)]).join("");
  return `${pick(letters.toUpperCase(), 1)}${pick(letters, 5)}-${pick(letters, 4)}-${pick("23456789", 4)}`;
}

// ── JSON Web Tokens, HS256 only ──
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (text, secret) => crypto.createHmac("sha256", secret).update(text).digest("base64url");
const HEADER = encode({ alg: "HS256", typ: "JWT" });

export function signJwt(payload, secret) {
  const text = `${HEADER}.${encode(payload)}`;
  return `${text}.${sign(text, secret)}`;
}

export function verifyJwt(token, secret, now = Date.now()) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3 || parts[0] !== HEADER) return null; // a fixed header rules out "alg: none"
  if (!safeEqual(parts[2], sign(`${parts[0]}.${parts[1]}`, secret))) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return payload.exp > now / 1000 ? payload : null;
  } catch {
    return null;
  }
}

// ── Authenticator app codes (TOTP, RFC 6238: SHA-1, 6 digits, 30 seconds) ──
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function newTotpSecret() {
  return Array.from(crypto.randomBytes(32), (b) => BASE32[b & 31]).join("");
}

function base32Decode(text) {
  let bits = "";
  for (const ch of text) bits += BASE32.indexOf(ch).toString(2).padStart(5, "0");
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}

export function totpAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = mac[19] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, "0");
}

// Returns the time step that matched, or null. Allows one step of clock drift each way,
// and refuses a step that has been used already.
export function verifyTotp(secret, code, lastStep = null, now = Date.now()) {
  const current = Math.floor(now / 30000);
  for (const step of [current, current - 1, current + 1]) {
    if (lastStep !== null && step <= lastStep) continue;
    if (safeEqual(totpAt(secret, step), String(code).trim())) return step;
  }
  return null;
}
