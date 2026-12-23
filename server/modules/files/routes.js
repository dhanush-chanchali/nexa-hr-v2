import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { Router } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { all, get, insert, tx } from "../../db/connection.js";
import { canReach, scopeFilter } from "../../lib/access.js";
import { audit } from "../../lib/audit.js";
import { sha256 } from "../../lib/crypto.js";
import { istDate } from "../../lib/dates.js";
import { text } from "../../lib/schemas.js";
import { allow } from "../../middleware/auth.js";
import { badRequest, forbidden, notFound, parse } from "../../middleware/errors.js";

export const router = Router();

// The type is read from the file's first bytes, not from its name.
const TYPES = [
  { ext: "pdf", mime: "application/pdf", label: "PDF", test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { ext: "png", mime: "image/png", label: "PNG", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: "jpg", mime: "image/jpeg", label: "JPG", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
];

router.post("/files", express.raw({ type: () => true, limit: config.maxUploadBytes }), (req, res) => {
  const { name, purpose } = parse(z.object({ name: text(200), purpose: z.enum(["document", "receipt"]) }), req.query);
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw badRequest("That file is empty");
  const type = TYPES.find((t) => t.test(req.body));
  if (!type) throw badRequest("Use a PDF, PNG or JPG file");
  const id = crypto.randomUUID();
  const stored = `${id}.${type.ext}`; // never the name the user gave
  const clean = path.basename(name).replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(-120);
  fs.mkdirSync(config.uploadDir, { recursive: true });
  fs.writeFileSync(path.join(config.uploadDir, stored), req.body, { flag: "wx", mode: 0o600 });
  tx(() => {
    insert("files", { id, emp_id: req.user.emp_id, original_name: clean, stored_name: stored, mime: type.mime, size: req.body.length, sha256: sha256(req.body), purpose, created_at: new Date().toISOString() });
    audit(req, "UPLOAD", "file", id, null, { name: clean, size: req.body.length });
  });
  res.status(201).json({ id, name: clean, size: req.body.length, type: type.label });
});

router.get("/files/:id", (req, res) => {
  const file = get("SELECT * FROM files WHERE id = ?", req.params.id);
  if (!file) throw notFound("File not found");
  const shared = get("SELECT 1 AS x FROM documents WHERE file_id = ? AND emp_id IS NULL", file.id); // company policies are for everyone
  if (!shared && !canReach(req.user, file.purpose === "receipt" ? "expense:read" : "documents:read", file.emp_id)) throw forbidden();
  const full = path.join(config.uploadDir, file.stored_name);
  if (!fs.existsSync(full)) throw notFound("The file is missing from storage");
  audit(req, "DOWNLOAD", "file", file.id);
  res.setHeader("Content-Type", file.mime);
  res.attachment(file.original_name);
  res.setHeader("Content-Type", file.mime);
  fs.createReadStream(full).pipe(res);
});

router.get("/documents", allow("documents:read"), (req, res) => {
  const scope = scopeFilter(req.user, "documents:read", req.query.view, "d.emp_id");
  res.json(all(`SELECT d.*, e.name AS emp_name FROM documents d LEFT JOIN employees e ON e.id = d.emp_id WHERE (d.emp_id IS NULL OR ${scope.sql}) ORDER BY d.upload_date DESC, d.id DESC`, ...scope.params));
});
const size = (bytes) => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
router.post("/documents", allow("documents:read"), (req, res) => {
  const body = parse(z.object({ title: text(150), category: text(60), file_id: text(64) }), req.body);
  const file = get("SELECT * FROM files WHERE id = ? AND emp_id = ? AND purpose = 'document'", body.file_id, req.user.emp_id);
  if (!file) throw badRequest("Choose a file first");
  const id = tx(() => {
    const n = insert("documents", { ...body, emp_id: req.user.emp_id, file_size: size(file.size), file_type: file.stored_name.split(".").pop().toUpperCase(), upload_date: istDate(), status: "Uploaded" });
    audit(req, "CREATE", "document", n, null, { title: body.title });
    return n;
  });
  res.status(201).json(get("SELECT * FROM documents WHERE id = ?", id));
});
