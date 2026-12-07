# ADR-0001: Kafka instead of RabbitMQ

Status: accepted
Date: 2026-12-07
Deciders: Islam and Abdo (confirm together)

## Context

Stampede needs asynchronous communication between four services. The system must preserve ordering per seat,
absorb a sale-open spike with backpressure, and rebuild read models by replaying history (invariant I6). A broker
choice that cannot replay or partition makes several planned concepts impossible to demonstrate.

## Options considered

1. Apache Kafka (KRaft): partitioned, replayable log; consumer groups; lag as a first-class backpressure signal;
   Schema Registry and Debezium integrate natively. Costs: heavier to run locally, steeper operational model.
2. RabbitMQ: simpler routing and per-message acknowledgement, easy local setup. Costs: no native replay of
   consumed messages, ordering is weaker under competing consumers, no partitions to learn.
3. Cloud queues (SQS/SNS or similar): operationally light but not locally reproducible and hides the mechanics
   we want to learn.

## Decision

Use Kafka in KRaft mode, one broker locally, with a three-broker setup added later to demonstrate leader election
and replication. Islam already has RabbitMQ experience from another project, so Kafka adds learning value.

## Consequences

- Easier: per-key ordering, replay for projection rebuilds, scaling consumers by partition, lag-based dashboards.
- Harder: partition count is hard to change later (ADR-0006), more infrastructure memory (see the local budget),
  and at-least-once semantics must be handled explicitly (ADR-0011).
- Validate by: a rebuild-from-offset-zero demo and a consumer rebalance demo under load.
