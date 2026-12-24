import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { openDb } from "../src/db.ts";
import { loadSeed } from "../src/seed.ts";
import type { Status, Worklist } from "../../shared/src/types.ts";

let app: FastifyInstance;
const TOKENS = {
  hannah: "hc-4f7a1d2e",
  marcus: "mr-9b3c5e61",
  lead: "gw-7c1e9b35",
};

const STATUS_ORDER: Record<Status, number> = { at_risk: 0, watch: 1, healthy: 2 };

function get(url: string, token: string | null = TOKENS.lead) {
  return app.inject({
    method: "GET",
    url,
    headers: token === null ? {} : { "x-manager-token": token },
  });
}

before(async () => {
  const db = openDb(":memory:");
  loadSeed(db);
  app = buildApp(db);
  await app.ready();
});

after(async () => {
  await app.close();
});

describe("GET /api/managers/me/worklist", () => {
  test("requires a valid manager token", async () => {
    const missing = await get("/api/managers/me/worklist", null);
    assert.equal(missing.statusCode, 401);
    assert.deepEqual(missing.json(), { error: "unauthorized" });

    const bad = await get("/api/managers/me/worklist", "nope");
    assert.equal(bad.statusCode, 401);
    assert.deepEqual(bad.json(), { error: "unauthorized" });
  });

  test("rejects invalid asOf with 400 bad_date", async () => {
    const res = await get("/api/managers/me/worklist?asOf=2026-02-29");
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.json(), { error: "bad_date" });
  });

  test("rejects invalid page and pageSize with 400 bad_page", async () => {
    const badQueries = [
      "page=0",
      "page=-1",
      "page=1.5",
      "page=abc",
      "pageSize=0",
      "pageSize=-5",
      "pageSize=101",
      "pageSize=2.5",
      "pageSize=xyz",
    ];
    for (const q of badQueries) {
      const res = await get(`/api/managers/me/worklist?asOf=2026-11-30&${q}`);
      assert.equal(res.statusCode, 400, `expected 400 for ${q}`);
      assert.deepEqual(res.json(), { error: "bad_page" });
    }
  });

  test("returns default page=1, pageSize=20, and priority-sorted items", async () => {
    const res = await get("/api/managers/me/worklist?asOf=2026-11-30", TOKENS.lead);
    assert.equal(res.statusCode, 200);
    const body = res.json() as Worklist;

    assert.equal(body.asOf, "2026-11-30");
    assert.equal(body.page, 1);
    assert.equal(body.pageSize, 20);
    assert.equal(body.total, 45);
    assert.equal(body.items.length, 20);

    for (let i = 1; i < body.items.length; i++) {
      assert.ok(STATUS_ORDER[body.items[i - 1].status] <= STATUS_ORDER[body.items[i].status]);
    }
  });

  test("paginates cleanly and returns empty items with true total past the end", async () => {
    const p1 = (await get("/api/managers/me/worklist?asOf=2026-11-30&page=1&pageSize=10")).json() as Worklist;
    const p2 = (await get("/api/managers/me/worklist?asOf=2026-11-30&page=2&pageSize=10")).json() as Worklist;
    const p5 = (await get("/api/managers/me/worklist?asOf=2026-11-30&page=5&pageSize=10")).json() as Worklist;
    const past = (await get("/api/managers/me/worklist?asOf=2026-11-30&page=6&pageSize=10")).json() as Worklist;

    assert.equal(p1.items.length, 10);
    assert.equal(p2.items.length, 10);
    assert.equal(p5.items.length, 5);
    assert.equal(past.items.length, 0);
    assert.equal(past.total, 45);

    const p1Ids = new Set(p1.items.map((i) => i.accountId));
    for (const item of p2.items) {
      assert.ok(!p1Ids.has(item.accountId));
    }
  });

  test("scopes book to manager on asOf while lead sees all salons", async () => {
    // Salon 1 belongs to Marcus on 2026-03-15, and to Hannah on 2026-11-30.
    const marcusMarch = (
      await get("/api/managers/me/worklist?asOf=2026-03-15&pageSize=100", TOKENS.marcus)
    ).json() as Worklist;
    const hannahMarch = (
      await get("/api/managers/me/worklist?asOf=2026-03-15&pageSize=100", TOKENS.hannah)
    ).json() as Worklist;
    const hannahNov = (
      await get("/api/managers/me/worklist?asOf=2026-11-30&pageSize=100", TOKENS.hannah)
    ).json() as Worklist;

    assert.ok(marcusMarch.items.some((i) => i.accountId === 1));
    assert.ok(!hannahMarch.items.some((i) => i.accountId === 1));
    assert.ok(hannahNov.items.some((i) => i.accountId === 1));
  });

  test("treats empty query params as defaults", async () => {
    const res = await get("/api/managers/me/worklist?asOf=&page=&pageSize=", TOKENS.hannah);
    assert.equal(res.statusCode, 200);
    const body = res.json() as Worklist;
    assert.match(body.asOf, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(body.page, 1);
    assert.equal(body.pageSize, 20);
  });
});
