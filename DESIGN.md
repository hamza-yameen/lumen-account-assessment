# Account health at scale (Part C)

## Where we are and what I'm designing for

Today the worklist calls `computeHealth` for every salon the manager holds, on every page load, and each call reads that salon's whole order history. 
The seed has 45 salons, 4 managers, 1,265 orders and 10,473 order lines over 12 months, in 2 time zones. That is about 28 orders per salon per year and 8 lines per order, so it is fast on a laptop.

I am designing for roughly 100x: **4,500 salons, 126k orders and about 1M order lines a year, 5 years of history, 100+ salons per manager.** 

This is my assumption, not a number I was given. 

At that size one worklist load would mean 100+ full recomputes, which is seconds of work for a page that Priya's team opens in a car park. The write side is small though: 126k orders a year is about 350 a day. So the problem is the read path, not the volume of orders.

## How and when health is computed

Right now we work out health every time someone opens the page. I would flip
that: work it out when the data changes, save the answer, and let the page just
read the saved answer.

![How health is computed](design-flow.svg)

How it works, step by step:

1. When an order, menu change or closure is saved, we also add that salon to a
   small "to do" table (`health_job`). Both are saved together, so we never
   save an order and forget to update its health.
2. A background worker takes salons from that table one at a time, runs the
   `computeHealth` we already have, and saves the result in `account_health`.
3. If the salon is part of a chain, the worker updates the whole chain. An
   order from one branch changes the parent's health too (this is what
   `resolveChainIds` handles today).
4. The worklist page reads `account_health` and nothing else.

**How fresh:** a new order should show on the worklist in under 10 seconds.
Priya said a score from last night is useless, so a nightly job alone is not
enough. We only get about 350 orders a day, so one worker can keep up easily.

**Why we still need a nightly job:** health can change even when nobody orders
anything. A salon that was fine yesterday can be late today just because a day
passed. So every night, just after midnight in the salon's own time zone, we
put every salon in that time zone on the "to do" list. That is 4,500 salons a
night. I have not timed one recompute on Postgres yet. If it takes about 20 ms,
the whole night run is about 90 seconds.

**Old dates:** the saved answer is only for today. If someone asks for a past
date with `asOf`, we work it out on the spot like we do now. I think that will
not happen often.

## Data model and indexes

![New tables](design-tables.svg)

- `rank` is the worklist sort order stored as a number, so the worklist is one
  index range scan with keyset paging. No sorting in the app.
- `manager_id` is copied from `assignment`, so a reassignment also queues a job.
- `health_job` has `salon_id` as its key, so ten orders in a minute for one
  salon become one recompute.
- `idx_sales_order_salon (salon_id, placed_at)` already exists and is what the
  recompute needs. I would keep it and add nothing else on orders yet.
- For the phone: the worklist row carries salon name and city, so the page
  needs one request (today the web app also calls `/accounts`). 20 rows a page,
  gzip, and an ETag so a reload with no change sends no body.

## Corrections after the fact

The schema has no `updated_at`, and returns are separate rows (24 in the seed).
I assume other corrections are edits or deletes of order rows. Either way I
would not try to apply the difference. Any insert, update or delete on an order
queues the salon, and the worker recomputes from the raw orders. The result is
the same no matter how many times it runs or in what order, so a late return
simply produces a new current health.

A correction never touches `bonus_snapshot`. If it falls in a quarter that is
already snapshotted, the worker writes a `bonus_adjustment` row instead, and
finance decides what to do with it.

## How the two notes shape this

They want opposite things from the same data, so they get separate tables.

**Priya (sales):** live health in `account_health`, updated within seconds,
overwritten freely, served in one small indexed query.

**Tom (finance):** `bonus_snapshot` is written once per salon per quarter and
the app's database role has no `UPDATE` or `DELETE` on it. The job runs per
time zone after the last local day of the quarter ends. The manager is whoever
the `assignment` row names on that last local day, so a mid-quarter move counts
for the new manager. The primary key stops a re-run from writing a second row.

Assumptions I would check with Tom: "the salon's own calendar" means calendar
quarters in the salon's time zone, not a different fiscal year; and since I
don't know what the bonus is calculated from, the snapshot stores the full
signals and spend rather than one number.

## What I would build first, and what waits

First, in this order:

1. `account_health`, `health_job` and the worker, with the worklist reading the
   table. This fixes the slow page.
2. The nightly per-time-zone refresh.
3. `bonus_snapshot` and its job, before the next quarter end.
4. `bonus_adjustment`, once finance says how they want corrections reported.

Later, when the numbers say so:

- Limit the recompute to the days the signals need, or keep daily spend totals,
  if one recompute gets slow with many years of history.
- Partition `sales_order` by year. Not needed at 126k rows a year.
- A read replica for the worklist.
- Kafka or CDC. A jobs table in Postgres does the same thing at this size with
  nothing new to run.
