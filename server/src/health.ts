import type { DatabaseSync } from "node:sqlite";
import type { Account, Health, Level, Reason, Status, Tier, Worklist } from "../../shared/src/types.ts";
import { listAccounts } from "./accounts.ts";
import type { Manager } from "./auth.ts";
import { addDays, daysBetween, toLocalDate } from "./dates.ts";

const GOLD_PENCE = 1_000_000;
const SILVER_PENCE = 300_000;

const TIER_RANK: Record<Tier, number> = { bronze: 0, silver: 1, gold: 2 };

type ProductRow = { id: number; stocked: number; replaced_by: number | null };
type ClosureRow = { from_date: string; to_date: string };
type OrderLineRow = {
  order_id: number;
  placed_at: string;
  kind: "sale" | "return";
  product_id: number;
  qty: number;
  unit_price_pence: number;
};

type LocalOrder = {
  date: string;
  kind: "sale" | "return";
  lines: { productId: number; qty: number; unitPricePence: number }[];
};

function roundHalfAwayFromZero(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * factor + Number.EPSILON)) / factor;
}

function tierFor(pence: number): Tier {
  if (pence >= GOLD_PENCE) return "gold";
  if (pence >= SILVER_PENCE) return "silver";
  return "bronze";
}

function closureDaysInRange(closures: ClosureRow[], start: string, end: string): number {
  if (end <= start) return 0;
  let closed = 0;
  for (const c of closures) {
    const overlapStart = c.from_date > start ? c.from_date : start;
    const overlapEnd = c.to_date < end ? c.to_date : end;
    if (overlapEnd >= overlapStart) {
      closed += daysBetween(overlapStart, overlapEnd) + 1;
    }
  }
  return closed;
}

function resolveChainIds(db: DatabaseSync, account: Account): {
  chainId: number | null;
  treatmentSalonIds: number[];
  orderSalonIds: number[];
} {
  if (account.parentId !== null) {
    const ownOrders = db
      .prepare("SELECT 1 FROM sales_order WHERE salon_id = ? LIMIT 1")
      .get(account.id);
    return {
      chainId: account.parentId,
      treatmentSalonIds: [account.id],
      orderSalonIds: ownOrders ? [account.id] : [account.parentId],
    };
  }
  const children = db
    .prepare("SELECT id FROM salon WHERE parent_id = ?")
    .all(account.id) as { id: number }[];
  if (children.length > 0) {
    const allIds = [account.id, ...children.map((c) => c.id)];
    return {
      chainId: account.id,
      treatmentSalonIds: allIds,
      orderSalonIds: allIds,
    };
  }
  return {
    chainId: null,
    treatmentSalonIds: [account.id],
    orderSalonIds: [account.id],
  };
}

function loadOrders(
  db: DatabaseSync,
  salonIds: number[],
  timezone: string,
  asOf: string,
): LocalOrder[] {
  const placeholders = salonIds.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT o.id AS order_id, o.placed_at, o.kind, l.product_id, l.qty, l.unit_price_pence
         FROM sales_order o
         JOIN order_line l ON l.order_id = o.id
        WHERE o.salon_id IN (${placeholders})
        ORDER BY o.placed_at, o.id`,
    )
    .all(...salonIds) as OrderLineRow[];

  const byOrder = new Map<number, LocalOrder>();
  for (const row of rows) {
    const date = toLocalDate(row.placed_at, timezone);
    if (date > asOf) continue;
    let order = byOrder.get(row.order_id);
    if (!order) {
      order = { date, kind: row.kind, lines: [] };
      byOrder.set(row.order_id, order);
    }
    order.lines.push({
      productId: row.product_id,
      qty: row.qty,
      unitPricePence: row.unit_price_pence,
    });
  }
  return [...byOrder.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function loadActiveMenuProductIds(
  db: DatabaseSync,
  salonIds: number[],
  asOf: string,
): number[] {
  const placeholders = salonIds.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT DISTINCT tp.product_id
         FROM treatment t
         JOIN treatment_product tp ON tp.treatment_id = t.id
        WHERE t.salon_id IN (${placeholders})
          AND t.added_on <= ?
          AND (t.removed_on IS NULL OR t.removed_on >= ?)
        ORDER BY tp.product_id`,
    )
    .all(...salonIds, asOf, asOf) as { product_id: number }[];
  return rows.map((r) => r.product_id);
}

/** Computes account health for `account` as of `asOf` (YYYY-MM-DD). */
export function computeHealth(db: DatabaseSync, account: Account, asOf: string): Health {
  console.log("computeHealth", account, asOf);
  const currentStart = addDays(asOf, -89);
  const previousEnd = addDays(asOf, -90);
  const previousStart = addDays(asOf, -179);

  const { chainId, treatmentSalonIds, orderSalonIds } = resolveChainIds(db, account);
  const products = new Map<number, ProductRow>(
    (db.prepare("SELECT id, stocked, replaced_by FROM product").all() as ProductRow[]).map((p) => [p.id, p]),
  );
  const closures = db
    .prepare("SELECT from_date, to_date FROM closure WHERE salon_id = ?")
    .all(account.id) as ClosureRow[];

  const orders = loadOrders(db, orderSalonIds, account.timezone, asOf);
  const menuProductIds = loadActiveMenuProductIds(db, treatmentSalonIds, asOf);

  const boughtInWindow = new Set<number>();
  const boughtBeforeWindow = new Set<number>();
  const saleDates: string[] = [];
  let currentPence = 0;
  let previousPence = 0;

  for (const order of orders) {
    const inCurrent = order.date >= currentStart && order.date <= asOf;
    const inPrevious = order.date >= previousStart && order.date <= previousEnd;
    if (order.kind === "sale") {
      saleDates.push(order.date);
    }
    for (const line of order.lines) {
      const amount = line.qty * line.unitPricePence;
      if (inCurrent) currentPence += amount;
      else if (inPrevious) previousPence += amount;

      if (order.kind === "sale" && line.qty > 0) {
        if (inCurrent) boughtInWindow.add(line.productId);
        else if (order.date < currentStart) boughtBeforeWindow.add(line.productId);
      }
    }
  }

  // Follow replacement chain to check if an unstocked/old product was replaced by an in-window purchase.
  const activeReplacementInWindow = (productId: number): number | null => {
    const seen = new Set<number>();
    let cur = products.get(productId)?.replaced_by ?? null;
    while (cur !== null && !seen.has(cur)) {
      seen.add(cur);
      const rep = products.get(cur);
      if (rep && rep.stocked === 1 && boughtInWindow.has(cur)) return cur;
      cur = rep?.replaced_by ?? null;
    }
    return null;
  };

  // 1. Coverage
  const coveredSet = new Set<number>();
  const missingSet = new Set<number>();
  for (const pid of menuProductIds) {
    const prod = products.get(pid);
    if (!prod) continue;
    if (prod.stocked === 0) {
      const rep = activeReplacementInWindow(pid);
      if (rep !== null) coveredSet.add(rep);
      continue;
    }
    if (boughtInWindow.has(pid)) {
      coveredSet.add(pid);
    } else {
      const rep = activeReplacementInWindow(pid);
      if (rep !== null) coveredSet.add(rep);
      else missingSet.add(pid);
    }
  }
  const covered = [...coveredSet].sort((a, b) => a - b);
  const missing = [...missingSet].sort((a, b) => a - b);
  const totalMenu = covered.length + missing.length;
  const coverageRatio = totalMenu === 0 ? null : roundHalfAwayFromZero(covered.length / totalMenu, 2);
  const coverageLevel: Level =
    coverageRatio === null ? "ok" : coverageRatio >= 0.75 ? "ok" : coverageRatio >= 0.5 ? "watch" : "risk";

  // 2. Cadence (use distinct sale days so same-day orders don't create 0-day gaps)
  const distinctSaleDays = [...new Set(saleDates)];
  let cadenceLevel: Level | null = null;
  let daysSinceLastOrder: number | null = null;
  let usualGapDays: number | null = null;
  if (distinctSaleDays.length > 0) {
    const lastOrderDate = distinctSaleDays[distinctSaleDays.length - 1];
    const rawSince = daysBetween(lastOrderDate, asOf);
    daysSinceLastOrder = Math.max(0, rawSince - closureDaysInRange(closures, lastOrderDate, asOf));

    if (distinctSaleDays.length >= 3) {
      const gaps: number[] = [];
      for (let i = 1; i < distinctSaleDays.length; i++) {
        const rawGap = daysBetween(distinctSaleDays[i - 1], distinctSaleDays[i]);
        const adjusted = Math.max(0, rawGap - closureDaysInRange(closures, distinctSaleDays[i - 1], distinctSaleDays[i]));
        gaps.push(adjusted);
      }
      const avgGap = gaps.reduce((sum, g) => sum + g, 0) / gaps.length;
      usualGapDays = roundHalfAwayFromZero(avgGap, 1);

      if (usualGapDays > 0 && daysBetween(account.openedOn, asOf) >= 14) {
        const over = daysSinceLastOrder - usualGapDays;
        if (daysSinceLastOrder > usualGapDays * 2 && over >= 7) cadenceLevel = "risk";
        else if (daysSinceLastOrder > usualGapDays * 1.5 && over >= 4) cadenceLevel = "watch";
        else cadenceLevel = "ok";
      }
    }
  }

  // 3. Dropped products
  const droppedProducts: number[] = [];
  for (const pid of boughtBeforeWindow) {
    const prod = products.get(pid);
    if (!prod || prod.stocked === 0) continue;
    if (boughtInWindow.has(pid)) continue;
    if (activeReplacementInWindow(pid) !== null) continue;
    droppedProducts.push(pid);
  }
  droppedProducts.sort((a, b) => a - b);
  const droppedLevel: Level =
    droppedProducts.length === 0 ? "ok" : droppedProducts.length <= 2 ? "watch" : "risk";

  // 4. Revenue trend
  let revenueLevel: Level | null = null;
  let revenueChange: number | null = null;
  if (previousPence > 0) {
    revenueChange = roundHalfAwayFromZero((currentPence - previousPence) / previousPence, 2);
    revenueLevel = revenueChange <= -0.25 ? "risk" : revenueChange <= -0.1 ? "watch" : "ok";
  }

  // 5. Tier
  const currentTier = tierFor(currentPence);
  const previousTier = tierFor(previousPence);
  const tierDrop = TIER_RANK[previousTier] - TIER_RANK[currentTier];
  const tierLevel: Level = tierDrop >= 2 ? "risk" : tierDrop === 1 ? "watch" : "ok";

  // Reasons (fixed order) and overall status
  const reasonChecks: [Reason, Level | null][] = [
    ["LOW_COVERAGE", coverageLevel],
    ["LATE_ORDER", cadenceLevel],
    ["DROPPED_PRODUCTS", droppedLevel],
    ["REVENUE_DOWN", revenueLevel],
    ["TIER_DOWN", tierLevel],
  ];
  const reasons = reasonChecks
    .filter(([, level]) => level === "watch" || level === "risk")
    .map(([reason]) => reason);

  const levels = reasonChecks.map(([, level]) => level);
  const status: Status = levels.includes("risk")
    ? "at_risk"
    : levels.includes("watch")
      ? "watch"
      : "healthy";

  return {
    accountId: account.id,
    chainId,
    asOf,
    status,
    tier: currentTier,
    reasons,
    signals: {
      coverage: { level: coverageLevel, ratio: coverageRatio, covered, missing },
      cadence: { level: cadenceLevel, daysSinceLastOrder, usualGapDays },
      dropped: { level: droppedLevel, products: droppedProducts },
      revenue: { level: revenueLevel, currentPence, previousPence, change: revenueChange },
      tier: { level: tierLevel, current: currentTier, previous: previousTier },
    },
  };
}

const STATUS_RANK: Record<Status, number> = { at_risk: 0, watch: 1, healthy: 2 };

function countRiskSignals(h: Health): number {
  const levels = [
    h.signals.coverage.level,
    h.signals.cadence.level,
    h.signals.dropped.level,
    h.signals.revenue.level,
    h.signals.tier.level,
  ];
  return levels.filter((l) => l === "risk").length;
}

function compareHealthPriority(a: Health, b: Health): number {
  return (
    STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
    countRiskSignals(b) - countRiskSignals(a) ||
    b.reasons.length - a.reasons.length ||
    TIER_RANK[b.tier] - TIER_RANK[a.tier] ||
    a.accountId - b.accountId
  );
}

/** Builds the sorted, paginated worklist for `manager` on `asOf`. */
export function buildWorklist(
  db: DatabaseSync,
  manager: Manager,
  asOf: string,
  page: number,
  pageSize: number,
): Worklist {
  console.log("Body: ", manager, asOf, page, pageSize);
  const accounts = listAccounts(db, manager, asOf);
  console.log("Accounts: ", accounts)
  const healthItems = accounts.map((account) => computeHealth(db, account, asOf));
  const sorted = [...healthItems].sort(compareHealthPriority);
  console.log("Sorted: ", sorted)
  const offset = (page - 1) * pageSize;
  return {
    asOf,
    page,
    pageSize,
    total: sorted.length,
    items: sorted.slice(offset, offset + pageSize),
  };
}
