import { buildApp } from "./app.ts";
import { openDb } from "./db.ts";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "localhost";

const db = openDb();
const seeded = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'manager'").get();
if (!seeded) {
  console.error("The database has no tables. Run `npm run seed` first.");
  process.exit(1);
}

const app = buildApp(db);

try {
  await app.listen({ port, host });
  console.log(`Lumen API listening on http://${host}:${port}`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
