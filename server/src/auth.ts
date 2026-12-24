import type { FastifyRequest } from "fastify";
import type { ManagerInfo } from "../../shared/src/types.ts";
import { unauthorized } from "./errors.ts";

export type Manager = ManagerInfo;

/**
 * Returns the manager who owns the `x-manager-token` header.
 * Throws 401 `{ "error": "unauthorized" }` when the token is missing or unknown.
 */
export function requireManager(req: FastifyRequest): Manager {
  const token = req.headers["x-manager-token"];
  if (typeof token !== "string" || token === "") {
    throw unauthorized();
  }
  const row = req.server.db
    .prepare("SELECT id, name, role FROM manager WHERE token = ?")
    .get(token) as Manager | undefined;
  if (!row) {
    throw unauthorized();
  }
  return { id: row.id, name: row.name, role: row.role };
}
