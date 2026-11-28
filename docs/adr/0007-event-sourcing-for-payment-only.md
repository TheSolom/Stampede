# ADR-0007: Event sourcing only in the Payment ledger

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

Money needs an audit trail, replayable balances, and tamper-evident history. Most other parts of the system do not
benefit enough to justify event sourcing's complexity.

## Options considered

1. Event-source the Payment aggregate with a hand-written event store, ledger entries derived in the same
   transaction.
2. Event-source everything. Costs: complexity everywhere for little gain.
3. Conventional state tables plus audit rows. Simplest, but no replay and no event-sourcing lesson.
4. Axon Framework for the event store. Productive but opinionated; hides mechanics we want to learn.

## Decision

Event-source Payment only, using Spring's JdbcClient and SQL (primary key on stream and version gives optimistic
concurrency). Keep Booking and Catalog state-based. Evaluate Axon later only as a comparison.

## Consequences

- Easier: reconciliation, I5 verification by rebuilding balances, and a focused learning target.
- Harder: Payment needs careful schema discipline; no ORM help by design.
- Validate by: rebuilding balances from the event stream and reconciling to zero.
