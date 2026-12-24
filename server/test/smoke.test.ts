import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { openDb } from "../src/db.ts";
import { loadSeed } from "../src/seed.ts";
import type { Account, ManagerInfo, MenuTreatment, Order, Product } from "../../shared/src/types.ts";

// Smoke tests for the routes that already exist. They run against the seed data in memory.

let app: FastifyInstance;
let token: string;

function get(url: string, withToken: string | null = token) {
  return app.inject({ method: "GET", url, headers: withToken === null ? {} : { "x-manager-token": withToken } });
}

before(async () => {
  const db = openDb(":memory:");
  loadSeed(db);
  token = (db.prepare("SELECT token FROM manager WHERE role = 'manager' ORDER BY id LIMIT 1").get() as { token: string }).token;
  app = buildApp(db);
  await app.ready();
});

after(async () => {
  await app.close();
});

describe("auth", () => {
  test("a request without a token gets 401", async () => {
    const response = await get("/api/managers/me", null);
    assert.equal(response.statusCode, 401);
    assert.deepEqual(response.json(), { error: "unauthorized" });
  });

  test("a request with an unknown token gets 401", async () => {
    const response = await get("/api/accounts", "not-a-token");
    assert.equal(response.statusCode, 401);
    assert.deepEqual(response.json(), { error: "unauthorized" });
  });

  test("a valid token returns the manager", async () => {
    const response = await get("/api/managers/me");
    assert.equal(response.statusCode, 200);
    const me = response.json() as ManagerInfo;
    assert.equal(typeof me.id, "number");
    assert.equal(typeof me.name, "string");
    assert.equal(me.role, "manager");
  });
});

describe("accounts", () => {
  test("the list holds the manager's accounts", async () => {
    const response = await get("/api/accounts");
    assert.equal(response.statusCode, 200);
    const accounts = response.json() as Account[];
    assert.ok(accounts.length > 0);
    for (const account of accounts) {
      assert.equal(typeof account.id, "number");
      assert.equal(typeof account.name, "string");
      assert.match(account.openedOn, /^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test("an account in the list can be read on its own", async () => {
    const [first] = (await get("/api/accounts")).json() as Account[];
    const response = await get(`/api/accounts/${first.id}`);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), first);
  });

  test("an account that does not exist gets 404", async () => {
    const response = await get("/api/accounts/999999");
    assert.equal(response.statusCode, 404);
    assert.deepEqual(response.json(), { error: "not_found" });
  });

  test("orders come with their lines", async () => {
    const [first] = (await get("/api/accounts")).json() as Account[];
    const response = await get(`/api/accounts/${first.id}/orders`);
    assert.equal(response.statusCode, 200);
    const orders = response.json() as Order[];
    assert.ok(orders.length > 0);
    for (const order of orders) {
      assert.match(order.placedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      assert.ok(order.kind === "sale" || order.kind === "return");
      assert.ok(order.lines.length > 0);
      for (const line of order.lines) {
        assert.ok(Number.isInteger(line.qty));
        assert.ok(Number.isInteger(line.unitPricePence));
      }
    }
  });

  test("the menu lists treatments and their products", async () => {
    const [first] = (await get("/api/accounts")).json() as Account[];
    const response = await get(`/api/accounts/${first.id}/menu`);
    assert.equal(response.statusCode, 200);
    const menu = response.json() as MenuTreatment[];
    assert.ok(menu.length > 0);
    for (const treatment of menu) {
      assert.equal(typeof treatment.name, "string");
      assert.ok(treatment.productIds.length > 0);
    }
  });
});

describe("products", () => {
  test("the catalogue is returned", async () => {
    const response = await get("/api/products");
    assert.equal(response.statusCode, 200);
    const products = response.json() as Product[];
    assert.ok(products.length > 0);
    for (const product of products) {
      assert.equal(typeof product.sku, "string");
      assert.ok(Number.isInteger(product.unitPricePence));
      assert.equal(typeof product.stocked, "boolean");
    }
  });

  test("the catalogue needs a token", async () => {
    const response = await get("/api/products", null);
    assert.equal(response.statusCode, 401);
  });
});
