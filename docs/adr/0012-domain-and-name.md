# ADR-0012: Domain is high-demand ticketing; the project is named Stampede

Status: accepted
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

The goal is to learn advanced backend engineering with NestJS and Java using a domain that genuinely needs the
concepts, with microservices and asynchronous communication as the baseline.

## Options considered

1. High-demand ticketing: contention on finite inventory forces sagas, outbox, idempotency, backpressure, CQRS.
2. Ride-hailing or delivery dispatch: geospatial matching and streaming location, but weaker consistency pressure.
3. Digital wallet with a double-entry ledger: rigorous, but less visual and fewer traffic-shaping concepts.

## Decision

Build a high-demand ticketing platform, named Stampede after the crowd rush it must survive. Confirmed by Islam on
2026-11-28. `ticketing` remains the technical namespace in Protobuf packages and topic names.

## Consequences

- Easier: every planned concept has a natural failure scenario and demo.
- Harder: the waiting-room and load-test work needs hardware sized scenarios (see the problem statement).
- Validate by: the invariant checker passing under the chaos-under-load run.
