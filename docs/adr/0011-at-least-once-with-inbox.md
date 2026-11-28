# ADR-0011: At-least-once delivery plus inbox deduplication instead of Kafka transactions

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

Exactly-once is often requested but does not extend across Kafka and Postgres: a database write cannot be made
atomic with an offset commit by a Kafka setting. Duplicates will happen on redelivery, rebalance, and retry.

## Options considered

1. At-least-once delivery, transactional outbox on the producer side, inbox deduplication on the consumer side.
2. Kafka transactions (exactly-once within Kafka). Helps consume-transform-produce entirely inside Kafka, such as
   Kafka Streams, but does not cover our database effects.
3. Best-effort delivery with compensation only. Cannot satisfy invariants I2 and I3.

## Decision

Use option 1. Every handler inserts `(consumer, event_id)` into the inbox in the same transaction as its effects
and its outbox rows, and commits the Kafka offset only after the transaction commits. Producers use `acks=all`
and idempotence.

## Consequences

- Easier: effectively-once business effects that survive crashes and redelivery, easy to demonstrate.
- Harder: inbox rows need pruning, and projection rebuilds must bypass the inbox using a new consumer group.
- Validate by: replaying the same message three times and observing exactly one business effect.
