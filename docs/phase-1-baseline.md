# Phase 1 Baseline: Naive Booking Service

> Measured on **2026-12-11** against the Phase 1 naive implementation. Every
> number below comes from an actual isolated run; nothing is estimated.

## 1. Environment & Configuration

| Item            | Value                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------- |
| Host            | Windows (`win32`), Docker Desktop `29.10.1`                                                        |
| Node.js         | `v26.14.0`                                                                                         |
| k6              | `v2.4.0` (`windows/amd64`)                                                                         |
| PostgreSQL      | `postgres:19` container (`stampede-postgres-1`, `localhost:5432`)                                  |
| Booking service | `services/booking-naive`, built with `tsc -p tsconfig.build.json`, started via `node dist/main.js` |
| Service env     | `services/booking-naive/.env` (copied from `services/booking-naive/.env.example`)                  |
| Booking port    | `3002` (`BOOKING_PORT=3002`)                                                                       |
| Database        | `postgresql://booking_svc:booking_dev@localhost:5432/booking`                                      |
| Dev seed        | `ENABLE_DEV_SEED=true`                                                                             |
| Fake payment    | `FAKE_PAYMENT_MIN_MS=50`, `FAKE_PAYMENT_MAX_MS=150`, `FAKE_PAYMENT_FAILURE_RATE=0`                 |
| k6 base URL     | `http://localhost:3002`                                                                            |

Each scenario ran in strict isolation with the sequence:

```powershell
mise exec -- task db:reset
mise exec -- task load SCENARIO=<steady|contention|spike|soak>
mise exec -- task check
```

There were **zero mid-run resets**. `task db:reset` truncates
`booking_seats, payments, bookings, seats, events CASCADE` before each run.
`POST /events/seed` executes once per scenario inside k6 `setup()`, so the
`http_201` counter includes that single setup request.

## 2. Scenario Configuration

| Scenario     | Executor                | Load                                                                                         | Seats seeded        | Mix                                                                  |
| ------------ | ----------------------- | -------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------- |
| `steady`     | `constant-arrival-rate` | 10 iter/s for 60s, `preAllocatedVUs=20`, `maxVUs=100`                                        | 300                 | 80% browse / 20% book                                                |
| `contention` | `per-vu-iterations`     | 200 VUs x 1 iteration, `maxDuration=30s`                                                     | 1 (`SEC-A-R01-S01`) | 100% book same seat                                                  |
| `spike`      | `ramping-arrival-rate`  | start 10/s -> 150/s (5s), 150/s for 30s, down to 0 (10s), `preAllocatedVUs=50`, `maxVUs=300` | 10,000              | 1 browse + 1 booking per iteration, deterministic seat per iteration |
| `soak`       | `constant-arrival-rate` | 15 iter/s for 3m, `preAllocatedVUs=30`, `maxVUs=200`                                         | 5,000               | 85% browse / 15% book                                                |

## 3. Measured Results

### 3.1 Throughput and Latency

| Scenario     | Iterations | Iterations/s | HTTP requests | HTTP req/s | Dropped iterations | `iteration_duration` p50 / p95 / p99 | `http_req_duration` p50 / p95 / p99 |
| ------------ | ---------: | -----------: | ------------: | ---------: | -----------------: | ------------------------------------ | ----------------------------------- |
| `steady`     |        601 |     9.998815 |           602 |  10.015452 |                  0 | 4.78ms / 140.63ms / 161.16ms         | 4.61ms / 140.48ms / 160.63ms        |
| `contention` |        200 |   245.533922 |           201 | 246.761592 |                  0 | 494.82ms / 727.58ms / 759.81ms       | 493.35ms / 726.91ms / 758.55ms      |
| `spike`      |        632 |    12.487172 |         1,265 |  24.994103 |              5,017 | 22.12s / 26.76s / 28.78s             | 11.28s / 19.22s / 20.41s            |
| `soak`       |      2,700 |    14.969125 |         2,701 |  14.974669 |                  0 | 26.73ms / 141.35ms / 173.99ms        | 26.52ms / 141.24ms / 173.75ms       |

Additional latency detail:

| Scenario     | `http_req_duration` min / avg / max | `iteration_duration` min / avg / max |
| ------------ | ----------------------------------- | ------------------------------------ |
| `steady`     | 2.64ms / 26.33ms / 172ms            | 2.64ms / 26.44ms / 172ms             |
| `contention` | 19.44ms / 491.4ms / 767.2ms         | 225.63ms / 495.39ms / 768.6ms        |
| `spike`      | 51.84ms / 10.75s / 21.03s           | 293.21ms / 21.53s / 32.69s           |
| `soak`       | 19.17ms / 41.82ms / 352.94ms        | 19.17ms / 41.92ms / 243.8ms          |

### 3.2 HTTP Status Counts

The required counters are explicit k6 `Counter` metrics. `http_201` includes
the one-time setup seed request; browse responses (`200`) are accumulated in
the fallback `http_no_status` counter and are listed for completeness.

| Scenario     | `http_201` | `http_402` | `http_404` | `http_409` | `http_422` | `http_500` | `http_timeout` (status 0) | `200` browse |
| ------------ | ---------: | ---------: | ---------: | ---------: | ---------: | ---------: | ------------------------: | -----------: |
| `steady`     |        116 |          0 |          0 |         12 |          0 |          0 |                         0 |          474 |
| `contention` |        201 |          0 |          0 |          0 |          0 |          0 |                         0 |            0 |
| `spike`      |        633 |          0 |          0 |          0 |          0 |          0 |                         0 |          632 |
| `soak`       |        390 |          0 |          0 |          0 |          0 |          0 |                         0 |        2,311 |

No `500` responses and no connection timeouts (`status === 0`) occurred in any
scenario. k6 reported `http_req_failed: 0.00%` everywhere except `steady`
(`1.99%`, i.e. the 12 intentional `409` conflicts, which k6 classifies as a
non-2xx response).

### 3.3 `task check` Output Per Scenario

`steady`:

```text
PASS I1: No double-sold seats
PASS I2: No captured payment without confirmed booking and sold allocation
PASS I3: No confirmed booking without captured payment
SKIP I4: No expired holds still marked held (hold_expires_at column not present in schema)
SKIP I5: Double-entry ledger balances to zero (PAYMENT_DATABASE_URL not configured (Phase 4+))
SKIP I6: Replayable projections match live read models (CATALOG_DATABASE_URL not configured (Phase 6+))
```

`contention`:

```text
FAIL I1: No double-sold seats (1 violation(s))
  - [3117b36a-7f27-4d16-8eae-c478c14f880e:SEC-A-R01-S01] Seat SEC-A-R01-S01 in event 3117b36a-7f27-4d16-8eae-c478c14f880e sold 200 times
PASS I2: No captured payment without confirmed booking and sold allocation
PASS I3: No confirmed booking without captured payment
SKIP I4: No expired holds still marked held (hold_expires_at column not present in schema)
SKIP I5: Double-entry ledger balances to zero (PAYMENT_DATABASE_URL not configured (Phase 4+))
SKIP I6: Replayable projections match live read models (CATALOG_DATABASE_URL not configured (Phase 6+))
```

`spike`:

```text
PASS I1: No double-sold seats
PASS I2: No captured payment without confirmed booking and sold allocation
PASS I3: No confirmed booking without captured payment
SKIP I4: No expired holds still marked held (hold_expires_at column not present in schema)
SKIP I5: Double-entry ledger balances to zero (PAYMENT_DATABASE_URL not configured (Phase 4+))
SKIP I6: Replayable projections match live read models (CATALOG_DATABASE_URL not configured (Phase 6+))
```

`soak`:

```text
PASS I1: No double-sold seats
PASS I2: No captured payment without confirmed booking and sold allocation
PASS I3: No confirmed booking without captured payment
SKIP I4: No expired holds still marked held (hold_expires_at column not present in schema)
SKIP I5: Double-entry ledger balances to zero (PAYMENT_DATABASE_URL not configured (Phase 4+))
SKIP I6: Replayable projections match live read models (CATALOG_DATABASE_URL not configured (Phase 6+))
```

## 4. Intentional Architectural Weaknesses

These outcomes are **by design** in Phase 1, not defects:

1. **Overselling via TOCTOU.** Availability is read with an unlocked `SELECT`
   before simulated payment and before the persistence transaction, with
   `SELECT ... FOR UPDATE` / conditional updates / version checks deliberately
   absent, and no uniqueness constraint on `booking_seats(event_id, seat_id)`.
   `contention` demonstrates the concrete result: 200 concurrent HTTP
   `POST /bookings` for the same seat produced **200/200 `201 Created`** and
   **200 sold `booking_seats` rows**, so `I1` correctly reports `FAIL`.
2. **Uncompensated simulated capture.** The in-process `FakePaymentService` has
   no outbox, saga, refund, or reconciliation. A persistence failure after
   capture rolls back all PostgreSQL writes and returns `500` while the
   simulated capture is not compensated. This is covered deterministically by
   `booking.rollback.integration.test.ts` and is intentionally not exercised by
   the load scenarios (`FAKE_PAYMENT_FAILURE_RATE=0`).

## 5. Measured Performance Behavior

These are observations, not predictions. No latency collapse is asserted for
load levels that were not actually run.

- **`steady`** sustained the requested 10 iterations/s for the full minute with
  zero dropped iterations. The median request was fast (4.6ms), while the 95th
  percentile was ~140ms because roughly 20% of iterations include the
  simulated 50–150ms payment delay plus writes. The 12 `409` responses are the
  expected outcome of reusing 300 seats across 127 booking attempts.
- **`contention`** completed 200 single-iteration VUs in 0.8s. Latency grew to a
  ~493ms median and ~727ms p95 as all 200 requests passed the unlocked seat
  read and queued on persistence; no request failed at the HTTP layer.
- **`spike`** hit the configured `maxVUs=300` ceiling and k6 logged
  `Insufficient VUs, reached 300 active VUs and cannot initialize more`.
  Only **632 of 5,650 scheduled iterations** completed; **5,017 iterations were
  dropped**. HTTP p95 reached ~19.2s and `iteration_duration` p95 ~26.8s. This
  is local host saturation under the 150 iter/s target, captured verbatim
  rather than assumed.
- **`soak`** ran the full 3 minutes at the requested 15 iterations/s with zero
  dropped iterations and 100% check success. Median latency was 26.5ms, p95
  ~141ms, and the slowest single request was ~353ms. No degradation trend was
  observed within the measured window.

## 6. Implementation Defects

**None observed during the baseline runs.** Every scenario produced only the
statuses expected from its workload (`201`, intentional `409` in `steady`, and
`200` browse responses). There were no `500` responses, no connection timeouts,
and no `task check` failures other than the intentional `I1` violation produced
by the `contention` overselling experiment.

Repository-tooling notes fixed while preparing this baseline (not service
defects):

- `oxfmt` formatting drift in three existing files was corrected.
- The placeholder `libs/messaging-node` and `services/gateway` packages had
  `typecheck`/`test` scripts without sources or a `tsconfig.json`; minimal
  placeholder configs/sources and `--passWithNoTests` were added so the
  repo-wide verification gate can run.
