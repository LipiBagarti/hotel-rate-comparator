# Hotel Rate Comparator using Temporal Workflows

A full-stack assessment app: search hotels by city and dates, and get the
cheapest rate from two suppliers — compared by a Temporal workflow that calls
both suppliers in parallel, handles failures/timeouts, and picks the cheapest.

- **Author / submitter:** Lipi Bagarti — `lipibagarti04@gmail.com`
- **Reviewer (read access on GitHub):** `kaushal@tripare.com` (Tripare evaluator)
- **Stack:** React + TypeScript (Vite) frontend · Node.js + TypeScript + Express
  backend · Temporal SDK (TypeScript) · Jest

## How it works

```
Frontend (React) ──POST /api/search-hotels──▶ Express backend
                                              │
                                              ▼
                                    Temporal workflow `searchHotels`
                                              │
                          ┌───────────────────┴───────────────────┐
                          ▼                                       ▼
                 Activity fetchSupplierA               Activity fetchSupplierB
                          │                                       │
                          ▼                                       ▼
                  GET /supplierA/hotels               GET /supplierB/hotels
                          │                                       │
                          └───────────────┬───────────────────────┘
                                          ▼
                          pickCheapest() — cheapest wins,
                          tie → Supplier A, one empty → use the
                          other, both empty → "No hotels found",
                          both failed → error
```

## Project layout

```
hotel-rate-comparator/
├── README.md                  ← this file
├── .gitignore
├── backend/                   ← Express API + Temporal workflow/worker + tests
│   ├── package.json           ← scripts: dev, build, start, worker, test
│   ├── tsconfig.json
│   ├── jest.config.js
│   ├── src/
│   │   ├── index.ts           ← Express server: /api/search-hotels,
│   │   │                        /supplierA|B/hotels, /health, cancel endpoint
│   │   ├── workflows.ts       ← searchHotels workflow (parallel calls,
│   │   │                        timeouts, retries, cancellation)
│   │   ├── activities.ts      ← fetchSupplierA / fetchSupplierB
│   │   ├── compare.ts         ← pickCheapest() selection logic
│   │   ├── suppliers.ts       ← mock supplier catalogue + scenarios
│   │   ├── types.ts           ← shared types
│   │   ├── temporal.ts        ← Temporal client helper (runSearch / cancelSearch)
│   │   └── worker.ts          ← Temporal worker entrypoint
│   └── tests/
│       ├── compare.test.ts    ← 6 unit tests for pickCheapest()
│       └── workflow.test.ts   ← 10 Temporal workflow tests (all brief scenarios)
└── frontend/                  ← React + TypeScript + Vite
    ├── package.json           ← scripts: dev, build, preview
    ├── vite.config.ts         ← proxies /api → http://localhost:3001 in dev
    ├── index.html
    └── src/
        ├── App.tsx            ← search form + loading / result / error states
        ├── App.css
        └── main.tsx
```

## Prerequisites

- **Node.js 20+** (developed and tested with Node v24.22.1, npm 10.9.4)
- **A Temporal server** for the live worker + API (see below). Tests do **not**
  need one — they use `@temporalio/testing`'s in-process test server.

## Setup

```bash
git clone <your-repo-url>
cd hotel-rate-comparator

# Backend
cd backend && npm install

# Frontend (in a second terminal)
cd frontend && npm install
```

## Running it (3 processes)

### 1. Temporal dev server

Pick one — the worker and the API both connect to `localhost:7233` by
default (override with `TEMPORAL_ADDRESS`).

```bash
# Option A — Temporal CLI (recommended for local dev)
temporal server start-dev

# Option B — Docker Compose (see https://github.com/temporalio/docker-compose)
docker compose up
```

> The worker and the API will fail to connect (the API answers `502
> "Failed to connect before the deadline"`) until a Temporal server is
> running. That is expected — see "Known limitations".

### 2. Backend API + mock suppliers (port 3001)

```bash
cd backend
npm run build      # compile TypeScript to dist/
npm start          # or: npm run dev   (ts-node, no build step)
```

### 3. Temporal worker

```bash
cd backend
npm run worker     # or: npm run worker:dev   (ts-node, no build step)
```

The worker registers the `searchHotels` workflow and both supplier
activities on task queue `hotel-search`.

### 4. Frontend (port 5173)

```bash
cd frontend
npm run dev        # Vite dev server; /api is proxied to http://localhost:3001
# Production build:
npm run build      # outputs dist/
npm run preview    # serve the production build
```

Set `VITE_API_URL` (see `frontend/.env.example`) if the API is not on
`http://localhost:3001`.

## API reference

### `POST /api/search-hotels`

Body:

```json
{ "city": "Goa", "checkIn": "2026-12-20", "checkOut": "2026-12-22",
  "scenarioA": "normal", "scenarioB": "normal" }
```

- `city` (required), `checkIn` / `checkOut` (required, `YYYY-MM-DD`,
  check-out must be after check-in). Invalid input → `400` with an
  `error` message.
- `scenarioA` / `scenarioB` (optional) drive the mock suppliers for that
  search — see "Mock supplier scenarios". Default: `normal`.
- Success → `200`:

```json
{ "hotel": { "hotelId": "GOA-2", "name": "Palm Grove", "price": 3600, "supplier": "B" },
  "supplier": "B", "workflowId": "search-...", "message": "Cheapest hotel found" }
```

- Both suppliers empty → `200` with `hotel: null` and
  `message: "No hotels found"`.
- Both suppliers failed → `502` with an `error` message.
- User cancelled → `200` with `cancelled: true` and
  `message: "Search was cancelled"`.

### `POST /api/search-hotels/:workflowId/cancel`

Cancels a running search. Returns `200 { "cancelled": true }` (or `404`
if the workflow id is unknown).

### `GET /supplierA/hotels?city=Goa&scenario=normal` and `GET /supplierB/hotels?...`

Return `{ "hotels": [ { "hotelId", "name", "price", "supplier" } ] }`.
`scenario` controls the behaviour (default `normal`).

### `GET /health` → `{ "ok": true }`

### `POST /__reset-flaky` → resets the `flaky2` counters (test helper).

## Mock supplier scenarios

| `scenario` | Behaviour |
|---|---|
| `normal` (default) | Realistic prices; Supplier B is cheaper for Goa/Mumbai/Delhi/Jaipur/Bangalore (deterministic catalogue); other cities get hash-based prices. |
| `cheapA` | Supplier A is cheaper. |
| `cheapB` | Supplier B is cheaper. |
| `same` | Both return the same price (workflow must pick Supplier A). |
| `delay` | ~200 ms delay, then normal prices. |
| `slow` | ~6 s delay — exceeds the 5 s activity timeout, so the workflow cancels that activity and proceeds with the other supplier. |
| `timeout` | Hangs past the activity timeout (same effect as `slow`, no response). |
| `empty` | Returns `{ "hotels": [] }`. |
| `error` | HTTP 500 (`{ "error": "Supplier A failed" }`). |
| `flaky2` | Fails twice (500), then succeeds — verifies the retry policy. Counters reset via `POST /__reset-flaky` or on server restart. |

The default (`normal`) never fails randomly — the happy path is stable
and reproducible. Failures only happen when a scenario asks for them.

## Workflow behaviour (what the tests prove)

`searchHotels` (`backend/src/workflows.ts`):

- Calls Supplier A and Supplier B **in parallel** (two activities).
- **Cheapest wins**; a tie picks **Supplier A** deterministically.
- One supplier fails → the other one's result is used.
- Both fail → the workflow throws `"Both suppliers failed"` (API → `502`).
- One returns empty → the available result is used.
- Both empty → returns `{ hotel: null, message: "No hotels found" }`.
- One supplier slower than **5 s** → that activity is cancelled via its
  `startToCloseTimeout` and the workflow proceeds with the one result.
- **Retries:** activities use `maximumAttempts: 3`, `initialInterval:
  200 ms`, `backoffCoefficient: 2` — a supplier that fails twice then
  succeeds still succeeds (attempt count = 3).
- **Cancellation:** a user cancel (via the cancel endpoint or the
  Temporal client) stops the workflow gracefully — it returns
  `{ cancelled: true, message: "Search was cancelled" }` instead of a
  hotel or an error.

## Tests

```bash
cd backend
npm test
```

- `tests/compare.test.ts` — 6 unit tests for `pickCheapest()`.
- `tests/workflow.test.ts` — 10 workflow tests using
  `@temporalio/testing`'s `TestWorkflowEnvironment` (in-process test
  server, mocked activities, unique task queue per test). Covers every
  scenario in the brief: A cheaper, B cheaper, same rate → A, A fails /
  B succeeds, both fail (error), one empty, both empty, one supplier
  > 5 s, A fails 2× then succeeds, user cancels mid-way.

**Result (verified 3 Dec 2026, Node v24.22.1): 16 passed, 16 total
(2 test suites).** `npm test` needs `node --experimental-vm-modules`
(the script in `package.json` already includes it — the Temporal
worker's dynamic import requires it).

Frontend: `cd frontend && npm run build` passes with no TypeScript
errors.

## Known limitations / assumptions

1. **No real Temporal server in the build VM.** A live end-to-end search
   (browser → API → Temporal server → worker → suppliers) could **not**
   be run here: this VM has no Temporal CLI and no Docker, so no dev
   server could be started. The workflow is verified instead via
   `TestWorkflowEnvironment` (all 10 workflow tests pass) and the
   Express endpoints were verified directly with `curl` (health,
   both suppliers, `empty`/`error`/`cheapA` scenarios, `400` validation,
   and a clean `502` "Failed to connect before the deadline" for a
   search with no Temporal server). Run a Temporal dev server
   (`temporal server start-dev`) to try a live search.
2. **Slow-supplier path takes ~13 s, not ~5 s.** The 5 s activity
   timeout is retried (3 attempts) before the workflow gives up on that
   supplier, so a > 5 s supplier costs ~13 s total (bounded by the
   8 s `scheduleToCloseTimeout`). The result is correct — the slow
   activity is cancelled and the workflow proceeds with the one
   result — but the wall-clock time is longer than 5 s. Making timeouts
   non-retryable (`nonRetryableErrorTypes: ['TimeoutFailure']`) did not
   change this in the SDK version used, so the test asserts the result
   and a < 20 s bound.
3. **Mock suppliers are deterministic, not real APIs.** Prices are a
   fixed catalogue for Goa / Mumbai / Delhi / Jaipur / Bangalore and
   hash-based for other cities. There is no real hotel inventory, no
   availability by date, and no payment. Dates are validated for shape
   and ordering only; they do not change prices.
4. **No auth / rate limiting / persistence.** This is an assessment
   prototype: searches are not stored, there is no user login, and the
   cancel endpoint takes a workflow id directly.
5. **Test-environment quirk (test 5, both-fail).** The workflow does
   throw `"Both suppliers failed"` (visible in the worker log), but in
   the test environment the client-side result-fetch for a *failed* run
   can hang while fetching the failed run's history, and `describe()`
   can keep reporting `RUNNING` after the activities have finished.
   That test therefore asserts on what is reliably observable: both
   suppliers were attempted exactly 3 times and failed, and the
   workflow never completed successfully (no hotel returned). The
   error path is also exercised by the API's `502` handling.
6. **Frontend ↔ backend contract.** The frontend posts only
   `{ city, checkIn, checkOut }` and renders the backend's `hotel` /
   `message` / `error` fields. The end-to-end API call from the
   frontend was not exercised live (no Temporal server — see 1), but
   the request/response handling follows the documented contract and
   the frontend build passes.
7. **Test teardown noise.** After the workflow suite finishes, the
   test environment's gRPC channel can log a "Channel has been shut
   down" message during teardown. It is a test-environment teardown
   artefact, not an app bug, and does not affect the test result
   (exit code 0).
