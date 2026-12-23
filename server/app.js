import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { get } from "./db/connection.js";
import { requireUser } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { csrfGuard, rateLimit, requestId, securityHeaders } from "./middleware/security.js";
import { router as auth } from "./modules/auth/routes.js";
import { router as people } from "./modules/people/routes.js";
import { router as attendance } from "./modules/attendance/routes.js";
import { router as leave } from "./modules/leave/routes.js";
import { router as payroll } from "./modules/payroll/routes.js";
import { router as work } from "./modules/work/routes.js";
import { router as talent } from "./modules/talent/routes.js";
import { router as engagement } from "./modules/engagement/routes.js";
import { router as files } from "./modules/files/routes.js";
import { router as platform } from "./modules/platform/routes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (config.isProduction) app.set("trust proxy", 1);
  app.use(requestId, securityHeaders);
  if (config.corsOrigins.length) app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use("/api", rateLimit({ windowMs: 60000, max: 600 }), csrfGuard);
  app.use("/api/files", requireUser); // check who it is before reading an upload
  app.use((req, res, next) => (req.path === "/api/files" ? next() : express.json({ limit: "200kb" })(req, res, next)));

  app.get("/api/health", (req, res) => res.json({ status: get("SELECT 1 AS ok").ok ? "ok" : "error", demo: config.demoMode }));
  app.use("/api/auth", auth);
  // Everything below needs a signed-in user.
  app.use("/api", requireUser);
  app.use("/api/attendance", attendance);
  app.use("/api/leaves", leave);
  app.use("/api/payroll", payroll);
  app.use("/api", people, work, talent, engagement, files, platform);
  app.use("/api", (req, res, next) => next(notFound("There is nothing at this address")));

  // After `npm run build`, this server can serve the app as well.
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "../dist");
  if (fs.existsSync(dist)) app.use(express.static(dist));
  app.use(errorHandler);
  return app;
}
