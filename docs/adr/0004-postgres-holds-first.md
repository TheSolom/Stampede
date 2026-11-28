# ADR-0004: Postgres conditional-update seat holds first, Redis only if measured

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

Double-booking is the core bug (I1). The tempting design is a Redis lock per seat, but a lock can be lost on
failover or after a long pause, so correctness cannot depend on it.

## Options considered

1. A single conditional `UPDATE` in Postgres that takes the hold only if the seat is available or its hold has
   expired. Atomic and authoritative. Costs: row contention at very high concurrency.
2. Redis `SET NX PX` locks in front of Postgres. Fast rejection, but a second system to keep consistent.
3. Application-level locking with advisory locks. Possible, but opaque and harder to test.

## Decision

Start with option 1, confirmed by a fencing check on confirm (`held_by` matches and the hold has not expired).
Add Redis as a fast-reject layer only if the Phase 5 load test shows Postgres row contention is the bottleneck.
Postgres remains the source of truth either way.

## Consequences

- Easier: one source of truth, simple reasoning, and a clear before-and-after story for Redis.
- Harder: if contention is severe, rejection traffic hits Postgres until Redis is added.
- Validate by: 1,000 concurrent requests for one seat produce exactly one winner, verified by the checker.
