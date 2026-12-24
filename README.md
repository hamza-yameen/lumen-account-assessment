# Lumen account health - engineering take-home

Thank you for taking the time to do this exercise.

Lumen Supply sells professional hair and beauty products to salons. Its
account managers each look after a book of salons. This repository is a
small part of Lumen's internal system: a Fastify API, a React web app and
a SQLite database with a year of data.

Lumen wants an **account health** view: each morning, a manager should
see which salons need a visit and what to talk about when they get there.

## What to do

| Part | Brief | Suggested time |
|---|---|---|
| A. Backend | [BRIEF.md](BRIEF.md), Part A: build the health and worklist endpoints | 1 h 45 min |
| B. Frontend | [BRIEF.md](BRIEF.md), Part B: build the worklist and account pages | 50 min |
| C. Design | [DESIGN-BRIEF.md](DESIGN-BRIEF.md): how this works when Lumen is much bigger | 40 min |
| D. Review | [review/PR.md](review/PR.md): review a teammate's pull request | 20 min |
| Setup and questions | | 25 min |

- Spend **about 4 hours** in total. Please do not spend much more.
- We do not expect everything finished. If you run short of time, do A
  first, then C, then B, then D, and tell us what you would do next.
  Partial work is scored part by part.
- Send your work within **72 hours** of receiving this exercise.

## Asking questions

The briefs are short and leave things out, as real briefs do. Some of
what matters is only visible in the data. Send the product owner any
question about how the product should behave: reply in the email thread
this exercise came in, or message us on LinkedIn. We answer within 4
working hours. Ask early. While you wait, write down the assumption you
are making and carry on. Asking good questions is part of the exercise,
not a sign of weakness.

## What to send us

A Git repository (or a zip of one) with:

1. **Your code** for parts A and B, with tests for what matters most.
   Keep the API contract in [BRIEF.md](BRIEF.md) exactly: we run our own
   tests against it.
2. **`DESIGN.md`**: your answer to Part C (1 to 2 pages).
3. **`REVIEW.md`**: your review of the pull request in Part D.
4. **`NOTES.md`**: the questions you asked and the answers, the
   assumptions you made where you had no answer, and what you would do
   next with more time.
5. **`AI-LOG.md`**: the AI tools you used, the main prompts, and where you
   changed, rejected or checked what they gave you. Using AI is fine. We
   want to see how you steer it.

In the interview you will walk us through your work and make one small
change to it live.

## Setup

You need **Node.js 24** or newer and npm. If you use nvm:
`nvm install 24 && nvm use 24` (fnm: `fnm install 24 && fnm use 24`).

```bash
npm ci            # install
npm run seed      # create server/data/lumen.db from server/data/seed.sql
npm run dev       # API on http://localhost:3000, web app on http://localhost:5173
npm test          # server tests
npm run typecheck # TypeScript checks for every package
```

`npm run seed` deletes the database and creates it again. Please do not
change `server/data/seed.sql`: we test with our own copy.

The server must keep honouring two environment variables, because our
tests start it with `npm start` and set them:

- `PORT` - the port to listen on (default 3000);
- `DB_PATH` - the SQLite file to use (default `server/data/lumen.db`).

Our tests install your submission with `npm ci --ignore-scripts`, then
run `npm start`. Do not rely on install scripts (`postinstall` and
similar), and keep `package-lock.json` in step with `package.json`.

The data covers **2025-12-01 to 2026-11-30**. Use `asOf=2026-11-30` to
see a normal day; later dates show every salon drifting, because no
orders exist after that.

## Signing in

There is no real login. Every API call sends an `x-manager-token` header.
The web app asks for a token and keeps it in the browser.

| Person | Role | Token |
|---|---|---|
| Hannah Clarke | manager | `hc-4f7a1d2e` |
| Marcus Reid | manager | `mr-9b3c5e61` |
| Elena Novak | manager | `en-2d8f6a40` |
| Grace Whitfield | lead (sees every salon) | `gw-7c1e9b35` |

## Layout

```text
shared/src/types.ts    types shared by server and web, including the health contract
server/src/            Fastify app, database access, existing routes
server/data/           schema.sql and seed.sql
server/test/           server tests (node:test)
web/src/               React app (Vite)
NOTES/                 notes from two colleagues
review/                the pull request for Part D
```

The existing routes are `GET /api/managers/me`, `/api/accounts`,
`/api/accounts/:id`, `/api/accounts/:id/orders`, `/api/accounts/:id/menu`
and `/api/products`. Money is in integer pence everywhere.

You may restructure the code, add libraries and add tests as you see fit.
Production runs PostgreSQL; SQLite is here so you need no setup.
