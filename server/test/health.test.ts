import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { openDb } from "../src/db.ts";
import { loadSeed } from "../src/seed.ts";
import type { Health } from "../../shared/src/types.ts";

let app: FastifyInstance;
const TOKENS = {
  hannah: "hc-4f7a1d2e",
  marcus: "mr-9b3c5e61",
  lead: "gw-7c1e9b35",
};

const REASON_ORDER = [
  "LOW_COVERAGE",
  "LATE_ORDER",
  "DROPPED_PRODUCTS",
  "REVENUE_DOWN",
  "TIER_DOWN",
];

function get(url: string, token: string | null = TOKENS.lead) {
  return app.inject({
    method: "GET",
    url,
    headers: token === null ? {} : { "x-manager-token": token },
  });
}

function isSortedAsc(nums: number[]): boolean {
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] < nums[i - 1]) return false;
  }
  return true;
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

describe("GET /api/accounts/:id/health", () => {
  test("requires a valid manager token", async () => {
    const missing = await get("/api/accounts/1/health?asOf=2026-11-30", null);
    assert.equal(missing.statusCode, 401);
    assert.deepEqual(missing.json(), { error: "unauthorized" });

    const bad = await get("/api/accounts/1/health?asOf=2026-11-30", "invalid-token");
    assert.equal(bad.statusCode, 401);
    assert.deepEqual(bad.json(), { error: "unauthorized" });
  });

  test("rejects invalid calendar dates with 400 bad_date", async () => {
    for (const badDate of ["2026-02-29", "2026-13-01", "2026-11-31", "not-a-date"]) {
      const res = await get(`/api/accounts/1/health?asOf=${badDate}`);
      assert.equal(res.statusCode, 400, `expected 400 for ${badDate}`);
      assert.deepEqual(res.json(), { error: "bad_date" });
    }
  });

  test("enforces book ownership on asOf while lead sees all salons", async () => {
    // Salon 1: Marcus (id 2) until 2026-03-31, Hannah (id 1) from 2026-04-01.
    const hannahBefore = await get("/api/accounts/1/health?asOf=2026-03-15", TOKENS.hannah);
    assert.equal(hannahBefore.statusCode, 404);
    assert.deepEqual(hannahBefore.json(), { error: "not_found" });

    const marcusBefore = await get("/api/accounts/1/health?asOf=2026-03-15", TOKENS.marcus);
    assert.equal(marcusBefore.statusCode, 200);

    const marcusAfter = await get("/api/accounts/1/health?asOf=2026-11-30", TOKENS.marcus);
    assert.equal(marcusAfter.statusCode, 404);

    const hannahAfter = await get("/api/accounts/1/health?asOf=2026-11-30", TOKENS.hannah);
    assert.equal(hannahAfter.statusCode, 200);

    const leadAny = await get("/api/accounts/1/health?asOf=2026-03-15", TOKENS.lead);
    assert.equal(leadAny.statusCode, 200);
  });

  test("returns valid Health shape, sorted IDs, and fixed reason order on 2026-11-30", async () => {
    const res = await get("/api/accounts/4/health?asOf=2026-11-30");
    assert.equal(res.statusCode, 200);
    const body = res.json() as Health;

    assert.equal(body.accountId, 4);
    assert.equal(body.chainId, null);
    assert.equal(body.asOf, "2026-11-30");
    assert.ok(["healthy", "watch", "at_risk"].includes(body.status));
    assert.ok(["gold", "silver", "bronze"].includes(body.tier));

    // Salon 4 dropped from 1,000,000 (gold) to 750,000 (silver)
    assert.equal(body.signals.revenue.currentPence, 750000);
    assert.equal(body.signals.revenue.previousPence, 1000000);
    assert.equal(body.signals.revenue.change, -0.25);
    assert.equal(body.signals.tier.previous, "gold");
    assert.equal(body.signals.tier.current, "silver");
    assert.ok(body.reasons.includes("REVENUE_DOWN"));
    assert.ok(body.reasons.includes("TIER_DOWN"));

    assert.ok(isSortedAsc(body.signals.coverage.covered));
    assert.ok(isSortedAsc(body.signals.coverage.missing));
    assert.ok(isSortedAsc(body.signals.dropped.products));

    const indices = body.reasons.map((r) => REASON_ORDER.indexOf(r));
    assert.ok(indices.every((idx) => idx !== -1));
    assert.ok(isSortedAsc(indices));
  });

  test("accounts for returns in net spend without treating returns as sales", async () => {
    // Salon 24 has a return on 2026-11-18 (-2 * 600 = -1200) -> net 354900
    const res = await get("/api/accounts/24/health?asOf=2026-11-30");
    assert.equal(res.statusCode, 200);
    const body = res.json() as Health;
    assert.equal(body.signals.revenue.currentPence, 354900);
  });

  test("subtracts closure days from cadence gaps", async () => {
    // Salon 15 was closed 2026-08-01..2026-08-31 (31 days)
    const res = await get("/api/accounts/15/health?asOf=2026-09-05");
    assert.equal(res.statusCode, 200);
    const body = res.json() as Health;
    assert.ok(body.signals.cadence.daysSinceLastOrder !== null);
    assert.ok(body.signals.cadence.usualGapDays !== null);
    // Days since last order must have the 31 August closure days subtracted
    assert.ok(body.signals.cadence.daysSinceLastOrder < 31);
  });

  test("handles unstocked and replaced products in coverage and dropped", async () => {
    // Products 13, 44, 53 are unstocked with replaced_by = null; they must never appear in missing or dropped
    const res = await get("/api/accounts/1/health?asOf=2026-11-30");
    assert.equal(res.statusCode, 200);
    const body = res.json() as Health;
    for (const unstockedId of [13, 44, 53]) {
      assert.ok(!body.signals.coverage.missing.includes(unstockedId));
      assert.ok(!body.signals.dropped.products.includes(unstockedId));
    }
  });

  test("returns null levels for newly opened salons without baseline history", async () => {
    // Salon 45 opened 2026-10-19
    const res = await get("/api/accounts/45/health?asOf=2026-11-30");
    assert.equal(res.statusCode, 200);
    const body = res.json() as Health;
    assert.equal(body.signals.revenue.previousPence, 0);
    assert.equal(body.signals.revenue.change, null);
    assert.equal(body.signals.revenue.level, null);
    assert.equal(body.signals.cadence.level, null);
    assert.ok(!body.reasons.includes("REVENUE_DOWN"));
    assert.ok(!body.reasons.includes("LATE_ORDER"));
  });

  test("uses default London today when asOf is omitted", async () => {
    const res = await get("/api/accounts/1/health");
    assert.equal(res.statusCode, 200);
    const body = res.json() as Health;
    assert.match(body.asOf, /^\d{4}-\d{2}-\d{2}$/);
  });
});
