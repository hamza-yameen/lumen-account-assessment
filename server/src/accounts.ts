import type { DatabaseSync } from "node:sqlite";
import type { Account, MenuTreatment, Order, Product } from "../../shared/src/types.ts";
import type { Manager } from "./auth.ts";

type SalonRow = {
  id: number;
  name: string;
  city: string;
  timezone: string;
  parent_id: number | null;
  opened_on: string;
};

const SALON_COLUMNS = "s.id, s.name, s.city, s.timezone, s.parent_id, s.opened_on";

function toAccount(row: SalonRow): Account {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    timezone: row.timezone,
    parentId: row.parent_id,
    openedOn: row.opened_on,
  };
}

/** The accounts the manager holds on `date`. A lead sees every account. */
export function listAccounts(db: DatabaseSync, manager: Manager, date: string): Account[] {
  if (manager.role === "lead") {
    const rows = db.prepare(`SELECT ${SALON_COLUMNS} FROM salon s ORDER BY s.name`).all();
    return (rows as SalonRow[]).map(toAccount);
  }
  const rows = db
    .prepare(
      `SELECT ${SALON_COLUMNS}
         FROM salon s
         JOIN assignment a ON a.salon_id = s.id
        WHERE a.manager_id = ?
          AND a.from_date <= ?
          AND (a.to_date IS NULL OR a.to_date >= ?)
        ORDER BY s.name`,
    )
    .all(manager.id, date, date);

  return (rows as SalonRow[]).map(toAccount);
}

/** One account, or undefined when it does not exist or the manager does not hold it on `date`. */
export function findAccount(
  db: DatabaseSync,
  manager: Manager,
  accountId: number,
  date: string,
): Account | undefined {
  return listAccounts(db, manager, date).find((account) => account.id === accountId);
}

export function listOrders(db: DatabaseSync, accountId: number): Order[] {
  const orders = db
    .prepare("SELECT id, placed_at, kind FROM sales_order WHERE salon_id = ? ORDER BY placed_at DESC, id DESC")
    .all(accountId) as { id: number; placed_at: string; kind: "sale" | "return" }[];
  const lines = db
    .prepare(
      `SELECT l.order_id, l.product_id, l.qty, l.unit_price_pence
         FROM order_line l
         JOIN sales_order o ON o.id = l.order_id
        WHERE o.salon_id = ?
        ORDER BY l.order_id, l.product_id`,
    )
    .all(accountId) as { order_id: number; product_id: number; qty: number; unit_price_pence: number }[];

  const byOrder = new Map<number, Order>();
  const result: Order[] = [];
  for (const row of orders) {
    const order: Order = { id: row.id, placedAt: row.placed_at, kind: row.kind, lines: [] };
    byOrder.set(row.id, order);
    result.push(order);
  }
  for (const line of lines) {
    byOrder.get(line.order_id)?.lines.push({
      productId: line.product_id,
      qty: line.qty,
      unitPricePence: line.unit_price_pence,
    });
  }
  return result;
}

export function listMenu(db: DatabaseSync, accountId: number): MenuTreatment[] {
  const treatments = db
    .prepare("SELECT id, name, added_on, removed_on FROM treatment WHERE salon_id = ? ORDER BY added_on, id")
    .all(accountId) as { id: number; name: string; added_on: string; removed_on: string | null }[];
  const links = db
    .prepare(
      `SELECT tp.treatment_id, tp.product_id
         FROM treatment_product tp
         JOIN treatment t ON t.id = tp.treatment_id
        WHERE t.salon_id = ?
        ORDER BY tp.treatment_id, tp.product_id`,
    )
    .all(accountId) as { treatment_id: number; product_id: number }[];

  const byTreatment = new Map<number, MenuTreatment>();
  const result: MenuTreatment[] = [];
  for (const row of treatments) {
    const treatment: MenuTreatment = {
      id: row.id,
      name: row.name,
      addedOn: row.added_on,
      removedOn: row.removed_on,
      productIds: [],
    };
    byTreatment.set(row.id, treatment);
    result.push(treatment);
  }
  for (const link of links) {
    byTreatment.get(link.treatment_id)?.productIds.push(link.product_id);
  }
  return result;
}

export function listProducts(db: DatabaseSync): Product[] {
  const rows = db
    .prepare("SELECT id, sku, name, category, unit_price_pence, stocked, replaced_by FROM product ORDER BY id")
    .all() as {
      id: number;
      sku: string;
      name: string;
      category: string;
      unit_price_pence: number;
      stocked: number;
      replaced_by: number | null;
    }[];
  return rows.map((row) => ({
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: row.category,
    unitPricePence: row.unit_price_pence,
    stocked: row.stocked === 1,
    replacedBy: row.replaced_by,
  }));
}
