import crypto from "node:crypto";
import { HttpError } from "./errors.js";

export function requestId(req, res, next) {
  req.id = crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
}

export function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), payment=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Content-Security-Policy", req.path.startsWith("/api/")
    ? "default-src 'none'; frame-ancestors 'none'"
    : "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
  if (req.path.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
  next();
}

// Other websites can't set this header on a request, so it blocks forged form posts.
export function csrfGuard(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || req.get("X-Requested-With") === "nexa-hr") return next();
  next(new HttpError(403, "Request blocked: missing X-Requested-With header"));
}

// Counts requests per key in memory. Enough for one server process.
export function rateLimit({ windowMs, max, key = (req) => req.ip, message = "Too many requests. Try again in a minute." }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
    const id = key(req);
    let hit = hits.get(id);
    if (!hit || hit.reset < now) hits.set(id, (hit = { count: 0, reset: now + windowMs }));
    hit.count += 1;
    if (hit.count <= max) return next();
    res.setHeader("Retry-After", Math.ceil((hit.reset - now) / 1000));
    next(new HttpError(429, message));
  };
}
