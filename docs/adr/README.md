# Architecture decision records

Write each ADR before building the thing it decides. One page each. Copy `0000-template.md` for new ones.
Status is "proposed" until both builders have agreed; then change it to "accepted" with the date.

| No.                                             | Decision                                                        | Status   |
| ----------------------------------------------- | --------------------------------------------------------------- | -------- |
| [0001](0001-kafka-over-rabbitmq.md)             | Kafka instead of RabbitMQ                                       | proposed |
| [0002](0002-protobuf-and-schema-registry.md)    | Protobuf plus Schema Registry, typed per-topic messages         | proposed |
| [0003](0003-orchestrated-saga.md)               | Orchestrated saga instead of choreography                       | proposed |
| [0004](0004-postgres-holds-first.md)            | Postgres conditional-update holds first, Redis only if measured | proposed |
| [0005](0005-outbox-poller-then-debezium.md)     | In-process outbox poller first, then Debezium                   | proposed |
| [0006](0006-seat-event-partition-key.md)        | Seat-event partition key: event_id first                        | proposed |
| [0007](0007-event-sourcing-for-payment-only.md) | Event sourcing only in the Payment ledger                       | proposed |
| [0008](0008-kysely-over-orm.md)                 | Kysely instead of an ORM on the Node side                       | proposed |
| [0009](0009-monorepo.md)                        | One monorepo for both stacks                                    | proposed |
| [0010](0010-confluent-js-client.md)             | Confluent JS client instead of Nest's Kafka transport           | proposed |
| [0011](0011-at-least-once-with-inbox.md)        | At-least-once delivery plus inbox deduplication                 | proposed |
| [0012](0012-domain-and-name.md)                 | Domain is ticketing; project named Stampede                     | accepted |
