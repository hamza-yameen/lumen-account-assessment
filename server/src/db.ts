import { DatabaseSync } from "node:sqlite";
import path from "node:path";

/** The server package folder, whatever the working directory is. */
export const serverRoot = path.resolve(import.meta.dirname, "..");

const defaultDbPath = path.join(serverRoot, "data", "lumen.db");

/** Opens the database. `DB_PATH` overrides the default file. */
export function openDb(dbPath: string = process.env.DB_PATH ?? defaultDbPath): DatabaseSync {
  return new DatabaseSync(dbPath);
}
