import { createApp } from "./app.js";
import { config } from "./config.js";
import { db } from "./db/connection.js";
import { migrate } from "./db/migrate.js";
import { seedIfNeeded, topUp } from "./db/seed/index.js";

await migrate({ log: console.log });
await seedIfNeeded({ log: console.log });

const server = createApp().listen(config.port, config.host, (err) => {
  if (err) {
    console.error(err.code === "EADDRINUSE" ? `Port ${config.port} is already in use. Is the server already running?` : err);
    process.exit(1);
  }
  console.log(`Nexa HR API: http://${config.host}:${config.port}${config.demoMode ? " (demo mode)" : ""}`);
});

if (config.demoMode) setInterval(() => topUp(), 30 * 60000).unref();

function stop() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
