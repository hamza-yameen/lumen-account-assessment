# PR #41: Quarterly bonus job for account managers

**Author:** Sam (backend)
**Reviewers:** you

## What this does

Finance asked for the account managers' quarterly bonus to be worked
out by the system instead of in a spreadsheet. This PR adds:

- a `bonus` table;
- `runBonusJob(db, quarter)` in `server/src/bonus.ts`, which works out
  the bonus for one quarter and writes one row per eligible salon;
- `POST /api/bonus/run?quarter=2026-Q3` (lead only), which runs the job;
- `GET /api/bonus?quarter=2026-Q3`, which returns a manager's bonus rows
  and their total. A lead can pass `managerId` to see a manager's rows.

## The rules (agreed with finance)

- A salon is **eligible** for a quarter when its net spend in that
  quarter did not fall against the quarter before, and it bought at
  least one product it did not buy in the quarter before.
- Returns count against spend (`qty` is negative on return lines).
- An eligible salon earns its manager **GBP 50**.
- Money is stored as integer pence, in an `amount_pence` column, like
  every other amount in the system.
- A salon counts for the manager who holds it **on the last day of the
  quarter**, and quarters follow the salon's own calendar (see
  `NOTES/finance.md`).
- Finance runs the job once, 10 working days after the quarter ends. It
  should be safe to run again if something goes wrong part-way.

## How to try it

```sh
npm run seed
npm run dev
curl -X POST -H "x-manager-token: gw-7c1e9b35" "http://localhost:3000/api/bonus/run?quarter=2026-Q3"
curl -H "x-manager-token: hc-4f7a1d2e" "http://localhost:3000/api/bonus?quarter=2026-Q3"
```

## Applying the diff

From the project root: `git apply review/bonus-eligibility.diff`. You do
not need to apply it to review it.

## Your task

Review this PR as you would a teammate's. Write your review in
`REVIEW.md`: what you would ask Sam to change before it merges, why,
and how serious each point is. You do not need to fix the code.
