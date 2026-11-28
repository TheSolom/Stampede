# ADR-0005: In-process outbox poller first, then Debezium

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

A database write and a Kafka publish cannot be atomic, so events must be written to an outbox table in the same
transaction and published afterwards. Publishing can be done by a poller or by change data capture.

## Options considered

1. In-process poller reading unpublished rows with `FOR UPDATE SKIP LOCKED`. Simple, but multiple poller
   instances can reorder events for the same key.
2. Debezium (Kafka Connect, outbox event router) reading the WAL. Preserves commit order and needs no polling,
   but adds Kafka Connect and replication setup.

## Decision

Build the poller first (Phase 3) and run a single instance or shard by key hash. Add Debezium later in Phase 3
as the order-preserving replacement. If time runs short, the poller stays; Debezium is in the Could tier.

## Consequences

- Easier: the ordering problem is understood before Debezium removes it, which is the actual lesson.
- Harder: two implementations to maintain briefly; outbox pruning is required for both.
- Validate by: killing a service between commit and publish loses no event and creates no duplicate effect.
