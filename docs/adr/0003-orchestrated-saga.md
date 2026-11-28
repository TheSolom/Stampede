# ADR-0003: Orchestrated saga instead of choreography

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

A booking spans seat holds (Booking) and payment (Payment). There is no distributed transaction, so failure
handling must be explicit, auditable, and testable.

## Options considered

1. Orchestration: Booking owns a persisted saga state machine and sends commands. Costs: Booking becomes more
   complex and a coordination point.
2. Choreography: services react to each other's events with no central coordinator. Costs: the flow is implicit,
   failure paths are scattered, and invariants are hard to verify.
3. A workflow engine (Temporal or similar). Powerful, but hides the mechanics we want to learn.

## Decision

Orchestrate in Booking with an explicit state machine (HOLDING, AUTHORIZING, CAPTURING, CONFIRMED, COMPENSATING,
CANCELLED), persisted in `saga_instances`, with a deadline sweeper. Every transition occurs in one database
transaction together with its outbox row and an optimistic version check.

## Consequences

- Easier: one place to read the whole flow, deterministic tests per transition, clear compensation logic.
- Harder: Booking carries the most intricate code (a risk for Builder A's workload); stale or out-of-order events
  must be ignored by checking the current state.
- Validate by: an automated test for each failure path in the event storm.
