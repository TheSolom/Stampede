# Stampede roadmap

About 16 weeks at 6 to 8 hours per person per week, realistically 19 with buffers after Phases 3, 5 and 7.
Exit criteria matter more than dates. A = Islam (NestJS), B = Abdo (Java), J = joint.

## Scope tiers (protect the first)

- Must: Phases 0 to 5, the invariant checker, outbox, inbox and DLQ handling, every saga failure path, the waiting room.
- Should: Phase 6 (rebuildable read models, live seat map), Pact, Grafana dashboards, a three-scenario chaos suite.
- Could: Debezium (the poller stays), OpenSearch, Kubernetes, the Axon comparison, a WebSocket variant.

If Phase 3 or 4 runs more than two weeks over, cut from Should and Could rather than compressing Must.

## Phases

| Phase | Weeks | Focus                                                                                        | Exit criterion                                                                                            |
| ----- | ----- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 0     | 1     | Foundations: decisions, contracts, local stack, CI, one Java to NestJS round trip            | `task up/topics/smoke` pass on both machines; CI green; one message round-trips with one trace ID         |
| 1     | 2-3   | Naive baseline, k6 scenarios, invariant checker (write it first)                             | Baseline report showing the double-booking race and latency collapse                                      |
| 2     | 4-5   | Split into four services, go asynchronous (no reliability patterns yet)                      | End-to-end booking across four services; one trace across all                                             |
| 3     | 6-7   | Reliability core: outbox, inbox, retry and DLQ, Schema Registry, Pact, then Debezium         | Killing any service between commit and publish loses no events and creates no duplicate effects           |
| 4     | 8-9   | Saga, compensation, deadlines; event-sourced ledger; flaky provider with resilience patterns | Every saga failure path has an automated test; I2, I3, I5 enforced by the checker                         |
| 5     | 10-11 | Holds under contention, waiting room, rate limiting, load shedding                           | Spike at 10:1 demand-to-seat: zero double sales, stable p99, documented with and without the waiting room |
| 6     | 12-13 | CQRS read models, search, rebuild tooling, SSE live seat map                                 | Delete and rebuild a read model under live traffic; I6 holds                                              |
| 7     | 14-15 | Dashboards as code, Pact across all pairs, chaos suite under load                            | One-command chaos run passes with a report                                                                |
| 8     | 16    | README, architecture diagram, ADR index, demo script, one-command reproduction               | A stranger can clone and reproduce the demo                                                               |

## Ownership summary

- A (Islam): gateway (waiting room, SSE, rate limits, load shedding), booking (inventory, holds, saga, outbox and
  inbox in `messaging-node`).
- B (Abdo): payment (event-sourced ledger, flaky provider, resilience), catalog (CQRS, search, rebuild),
  `messaging-java`, plus platform work: invariant checker, k6 scenarios, Kafka Connect and Debezium setup.
- J: contracts, CI, observability standards, chaos suite, demo.

## Weekly rhythm

A 60-minute sync that ends with a failure demo from that week's work, plus a short written status. PRs are small
(merged within two days) and reviewed for design: idempotency, redelivery, reordering, crash mid-handler, which
invariant it protects, which metric or trace shows it working.
