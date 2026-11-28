# ADR-0006: Seat-event partition key: event_id first, composite if a hot partition appears

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

Seat events must be ordered per seat. A sale concentrates load on one event, so the key choice determines whether
one partition handles the whole spike.

## Options considered

1. Key by event_id: simple, total ordering per event. Costs: one hot partition during a sale.
2. Key by event_id plus section: ordering per section, load spread across partitions. Costs: no ordering across
   sections, slightly more complex consumers.
3. Key by seat_id: finest ordering, maximum spread. Costs: many keys, harder to reason about section-level reads.

## Decision

Start with event_id and 6 partitions for seat and booking topics. Measure consumer lag by partition during the
Phase 5 spike test; if a partition is hot, move to event_id plus section through a new topic version.

## Consequences

- Easier: simplest correct start and a real measurement to justify any change.
- Harder: changing keys later requires a new topic version and a migration plan; partition count cannot be raised
  without reshuffling keys.
- Validate by: the Phase 5 spike test with per-partition lag on a Grafana dashboard.
