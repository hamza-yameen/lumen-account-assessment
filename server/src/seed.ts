import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { DatabaseSync } from "node:sqlite";
import { openDb, serverRoot } from "./db.ts";

const TABLES = [
  "closure",
  "order_line",
  "sales_order",
  "treatment_product",
  "treatment",
  "product",
  "assignment",
  "salon",
  "manager",
];

function readData(file: string): string {
  return readFileSync(path.join(serverRoot, "data", file), "utf8");
}

/** Drops every table, creates the schema again and loads data/seed.sql. */
export function loadSeed(db: DatabaseSync): void {
  db.exec("PRAGMA foreign_keys = OFF");
  for (const table of TABLES) {
    db.exec(`DROP TABLE IF EXISTS ${table}`);
  }
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("BEGIN");
  try {
    db.exec(readData("schema.sql"));
    db.exec(readData("seed.sql"));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function count(db: DatabaseSync, table: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
  return row.n;
}

// `npm run seed`. The real path is compared so a symlinked folder still counts as the entry point.
const entryPoint = process.argv[1] ? realpathSync(process.argv[1]) : "";
if (entryPoint === fileURLToPath(import.meta.url)) {
  const db = openDb();
  loadSeed(db);
  const summary = ["manager", "salon", "product", "treatment", "sales_order", "order_line"]
    .map((table) => `${count(db, table)} ${table}`)
    .join(", ");
  db.close();
  console.log(`Seeded: ${summary}.`);
}
