// npm run migrate
import { migrate } from "./migrate.js";
import { seedIfNeeded } from "./seed/index.js";

const applied = await migrate({ log: console.log });
await seedIfNeeded({ log: console.log });
console.log(applied.length ? "Database is up to date." : "Nothing to migrate.");
