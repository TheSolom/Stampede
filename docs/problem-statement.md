# Problem statement

Project: Stampede (domain: high-demand ticketing; confirmed 2026-11-28)
Owners: Builder A = Islam (gateway, booking; NestJS) | Builder B = Abdo, add name (payment, catalog; Java)
Last updated: 2026-11-28

## Scenario

An organizer publishes an event with a seat map. When sales open, a very large crowd arrives within seconds for a
small, finite set of seats. Users queue in a waiting room, are admitted at a controlled rate, hold seats briefly,
pay, and receive tickets. The system must stay correct under the spike, under duplicate and reordered messages,
and when any single component dies mid-booking.

Design load (sized to local hardware, keeping a 10:1 demand-to-seat ratio): 3,000 virtual users against 300 seats.
The ratio matters more than the absolute numbers; revisit after measuring the Phase 1 baseline.

## Invariants (never violated; verified by the invariant checker after every load and chaos run)

- I1: A seat is never sold to two buyers.
- I2: A buyer is never charged without receiving a ticket, or a void or refund is issued.
- I3: A ticket is never issued without a captured payment.
- I4: Holds always expire; a crashed client cannot lock a seat forever.
- I5: The ledger always balances (the sum of all entries is zero, per transaction and overall).
- I6: Replaying any event stream reproduces the same read models.

## Business rules (assumptions the design depends on)

- A booking covers 1 to 6 seats of a single event.
- A seat hold lasts 5 minutes. The saga deadline is 3 minutes, always shorter than the hold, so the saga normally
  ends a stuck booking before the hold expires. Payment is never authorized when less than 60 seconds of hold remain.
- Payment is authorized, then captured immediately after authorization succeeds. A failure before capture is
  undone with a void; a failure after capture is undone with a refund.
- Admission to the booking API requires a signed admission token from the waiting room. Booking requests carry an
  idempotency key; reusing a key with a different payload is rejected.
- Money is integer minor units with an ISO currency code. Never floats.
- The payment provider is a mock with configurable failure modes. No real card data ever enters the system.

## Non-goals

Full identity management (stub JWTs only), real payment providers, pricing engines, seat-selection UX beyond a
minimal live seat-map page, mobile apps, multi-region deployment, a polished frontend.

## Service-level objectives (hypotheses; calibrate after the Phase 1 baseline, then freeze)

- Correctness: zero violations of I1 to I6 in every load and chaos run. Absolute, not a percentage.
- Latency: for admitted users at design load, POST /bookings p95 under 500 ms and p99 under 1.5 s.
- Saga duration: hold to confirmed under 5 s at p95 with the mock provider's normal profile.
- Consumer lag: under 5 s in steady state; back under 5 s within 60 s after a spike.
- Clean finish: dead-letter queues empty at the end of every non-chaos run.

## Success criteria for the project

- All six invariants hold under the chaos-under-load run, reproducibly, with one command.
- Every advanced concept in the plan has a documented failure demo and an ADR.
- Both builders can explain, without notes, how each saga failure path recovers and why each pattern was needed.
- A stranger can clone the repo, run one command, and reproduce the demo.

## Decisions

| Decision                                                                                                  | Status                            |
| --------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Domain: ticketing (alternatives considered: ride dispatch, wallet ledger)                                 | Confirmed 2026-11-28              |
| Project name: Stampede                                                                                    | Confirmed 2026-11-28              |
| Language split: Builder A on NestJS, Builder B on Java                                                    | Confirmed                         |
| Service ownership: A = gateway + booking, B = payment + catalog (B also owns checker, k6, Debezium setup) | Proposed, confirm in session      |
| Repo layout: one monorepo                                                                                 | Proposed (ADR-0009)               |
| Generated code: gitignored, generated in CI and locally                                                   | Proposed                          |
| Design load and SLO numbers above                                                                         | Proposed, calibrate after Phase 1 |
