import Fastify from "fastify";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { findAccount, listAccounts, listMenu, listOrders, listProducts } from "./accounts.ts";
import { requireManager } from "./auth.ts";
import type { Manager } from "./auth.ts";
import { isValidDate, today } from "./dates.ts";
import { HttpError, notFound } from "./errors.ts";
import { buildWorklist, computeHealth } from "./health.ts";
import type { Account } from "../../shared/src/types.ts";

declare module "fastify" {
  interface FastifyInstance {
    db: DatabaseSync;
  }
}

type IdParams = { Params: { id: string } };

export function buildApp(db: DatabaseSync): FastifyInstance {
  const app = Fastify({ logger: process.env.LOG_LEVEL ? { level: process.env.LOG_LEVEL } : false });
  app.decorate("db", db);

  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.code });
    }
    app.log.error(error);
    return reply.code(500).send({ error: "internal_error" });
  });

  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: "not_found" }));

  /** The account in the URL, when the caller holds it today. Otherwise 404. */
  function requireAccount(req: FastifyRequest<IdParams>, manager: Manager): Account {
    const id = Number(req.params.id);
    const account = Number.isInteger(id) ? findAccount(db, manager, id, today()) : undefined;
    if (!account) {
      throw notFound();
    }
    return account;
  }

  function parseAsOf(raw?: string): string {
    const asOf = raw === undefined || raw === "" ? today() : raw;
    if (!isValidDate(asOf)) {
      throw new HttpError(400, "bad_date");
    }
    return asOf;
  }

  function parsePositiveInt(raw: string | undefined, fallback: number, max?: number): number {
    if (raw === undefined || raw === "") return fallback;
    if (!/^-?\d+$/.test(raw)) {
      throw new HttpError(400, "bad_page");
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 1 || (max !== undefined && value > max)) {
      throw new HttpError(400, "bad_page");
    }
    return value;
  }

  app.get("/api/managers/me", async (req) => requireManager(req));

  app.get<{ Querystring: { asOf?: string; page?: string; pageSize?: string } }>(
    "/api/managers/me/worklist",
    async (req) => {
      const manager = requireManager(req);
      const asOf = parseAsOf(req.query.asOf);
      const page = parsePositiveInt(req.query.page, 1);
      const pageSize = parsePositiveInt(req.query.pageSize, 20, 100);
      return buildWorklist(db, manager, asOf, page, pageSize);
    },
  );

  app.get("/api/accounts", async (req) => listAccounts(db, requireManager(req), today()));

  app.get<IdParams>("/api/accounts/:id", async (req) => requireAccount(req, requireManager(req)));

  app.get<IdParams>("/api/accounts/:id/orders", async (req) =>
    listOrders(db, requireAccount(req, requireManager(req)).id),
  );

  app.get<IdParams>("/api/accounts/:id/menu", async (req) =>
    listMenu(db, requireAccount(req, requireManager(req)).id),
  );

  app.get<IdParams & { Querystring: { asOf?: string } }>("/api/accounts/:id/health", async (req) => {
    const manager = requireManager(req);
    const asOf = parseAsOf(req.query.asOf);
    const id = Number(req.params.id);
    const account = Number.isInteger(id) && id > 0 ? findAccount(db, manager, id, asOf) : undefined;
    if (!account) {
      throw notFound();

    }
    return computeHealth(db, account, asOf);
  });

  app.get("/api/products", async (req) => {
    requireManager(req);
    return listProducts(db);
  });

  return app;
}
