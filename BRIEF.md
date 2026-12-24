# Brief: account health (parts A and B)

## Why

Lumen's account managers visit salons to grow what they buy from us and
to stop them drifting to other suppliers. Today they guess who to visit.
We want each manager to open a list every morning that puts the salons
needing attention first, and to see at a glance why.

A salon's **menu** lists the treatments it offers, and each treatment
uses certain products. If a salon offers treatments that need products we
sell, but does not buy them from us, it is buying them somewhere else.
That gap is the biggest signal we have.

## Health

Look at **the last 90 days**. A salon's health comes from five signals:

- **Coverage** - how many of the products its menu needs it buys from us.
- **Cadence** - whether it is ordering as often as it usually does.
- **Dropped products** - products it used to buy from us and has stopped
  buying.
- **Revenue trend** - whether it is spending more or less than before.
- **Tier** - Gold, Silver or Bronze by quarterly spend, and whether it
  has slipped.

Each signal is `ok`, `watch` or `risk`, or `null` when it cannot be
worked out. The salon's status is `healthy`, `watch` or `at_risk`, with
the reasons behind it. The worklist shows the worst salons first.

## Part A: backend

Build two endpoints. Keep the contract below exactly: field names,
types, error codes and status codes. The types are in
`shared/src/types.ts`.

### `GET /api/accounts/:id/health?asOf=YYYY-MM-DD`

- `asOf` is optional. The default is today's date in London (Lumen's head
  office).
- `400 { "error": "bad_date" }` when `asOf` is not a real calendar date.
- `401 { "error": "unauthorized" }` without a valid `x-manager-token`.
- `404 { "error": "not_found" }` when the account does not exist or is not
  in the caller's book on `asOf`. A lead sees every account.
- `200` with a `Health` object.

### `GET /api/managers/me/worklist?asOf=&page=&pageSize=`

- The caller's book on `asOf` (a lead: every account), sorted, then
  paged. `total` counts every listed account.
- `asOf` as above. `page` defaults to 1 and `pageSize` to 20.
- `400 { "error": "bad_page" }` when `page` or `pageSize` is not an
  integer, `page < 1`, `pageSize < 1` or `pageSize > 100`.
- `401` as above.
- `200` with `{ asOf, page, pageSize, total, items: Health[] }`. A page
  past the end returns `items: []` with the true `total`.

### `Health`

```ts
type Level = "ok" | "watch" | "risk";
type Health = {
  accountId: number;          // the account asked for (worklist: the listed account)
  chainId: number | null;
  asOf: string;
  status: "healthy" | "watch" | "at_risk";
  tier: "gold" | "silver" | "bronze";
  reasons: Reason[];
  signals: {
    coverage: { level: Level; ratio: number | null; covered: number[]; missing: number[] };
    cadence:  { level: Level | null; daysSinceLastOrder: number | null; usualGapDays: number | null };
    dropped:  { level: Level; products: number[] };
    revenue:  { level: Level | null; currentPence: number; previousPence: number; change: number | null };
    tier:     { level: Level; current: Tier; previous: Tier };
  };
};
```

- `reasons` holds one code for each signal whose level is `watch` or
  `risk`, in this order: `LOW_COVERAGE`, `LATE_ORDER`,
  `DROPPED_PRODUCTS`, `REVENUE_DOWN`, `TIER_DOWN`. A `null` level adds no
  reason.
- `covered`, `missing` and `products` are product ids, sorted ascending.
- `ratio` and `change` are rounded to 2 decimal places and `usualGapDays`
  to 1, half away from zero.

## Part B: frontend

Build two pages in the web app for a signed-in manager:

- **Worklist** - their salons in priority order, showing status, tier and
  reasons, so they can choose today's visits in a few seconds.
- **Account** - one salon's health: each signal, the products to pitch
  (what the menu needs and the salon does not buy from us) and the
  products to win back (what it has stopped buying).

Handle loading, empty and error states. Use product names, not ids.
Keep it simple and usable; we are not judging visual polish.
