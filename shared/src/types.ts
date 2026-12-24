// Types shared by the server and the web app. Types only: nothing here runs.

// ---------------------------------------------------------------------------
// Existing routes
// ---------------------------------------------------------------------------

export type Role = "manager" | "lead";

/** GET /api/managers/me */
export type ManagerInfo = {
  id: number;
  name: string;
  role: Role;
};

/** GET /api/accounts and GET /api/accounts/:id */
export type Account = {
  id: number;
  name: string;
  city: string;
  timezone: string;
  parentId: number | null;
  openedOn: string;
};

export type OrderLine = {
  productId: number;
  qty: number;
  unitPricePence: number;
};

/** GET /api/accounts/:id/orders */
export type Order = {
  id: number;
  placedAt: string;
  kind: "sale" | "return";
  lines: OrderLine[];
};

/** GET /api/accounts/:id/menu */
export type MenuTreatment = {
  id: number;
  name: string;
  addedOn: string;
  removedOn: string | null;
  productIds: number[];
};

/** GET /api/products */
export type Product = {
  id: number;
  sku: string;
  name: string;
  category: string;
  unitPricePence: number;
  stocked: boolean;
  replacedBy: number | null;
};

/** Every error response. */
export type ApiError = {
  error: string;
};

// ---------------------------------------------------------------------------
// Account health (the pinned contract - see BRIEF.md)
//   GET /api/accounts/:id/health?asOf=YYYY-MM-DD      -> Health
//   GET /api/managers/me/worklist?asOf=&page=&pageSize= -> Worklist
// ---------------------------------------------------------------------------

export type Level = "ok" | "watch" | "risk";

export type Tier = "gold" | "silver" | "bronze";

export type Status = "healthy" | "watch" | "at_risk";

export type Reason =
  | "LOW_COVERAGE"
  | "LATE_ORDER"
  | "DROPPED_PRODUCTS"
  | "REVENUE_DOWN"
  | "TIER_DOWN";

export type Health = {
  /** The account the caller asked for (worklist: the listed account). */
  accountId: number;
  /** Head office id when the account is in a chain. */
  chainId: number | null;
  asOf: string;
  status: Status;
  tier: Tier;
  /** Fixed order: LOW_COVERAGE, LATE_ORDER, DROPPED_PRODUCTS, REVENUE_DOWN, TIER_DOWN. */
  reasons: Reason[];
  signals: {
    coverage: { level: Level; ratio: number | null; covered: number[]; missing: number[] };
    cadence: { level: Level | null; daysSinceLastOrder: number | null; usualGapDays: number | null };
    dropped: { level: Level; products: number[] };
    revenue: { level: Level | null; currentPence: number; previousPence: number; change: number | null };
    tier: { level: Level; current: Tier; previous: Tier };
  };
};

export type Worklist = {
  asOf: string;
  page: number;
  pageSize: number;
  total: number;
  items: Health[];
};
