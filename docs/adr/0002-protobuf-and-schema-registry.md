# ADR-0002: Protobuf plus Schema Registry, typed per-topic messages

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

Two builders in two languages exchange events. Without a single enforced contract, field names and types drift and
breakage appears only at integration time. We also want to practice schema evolution.

## Options considered

1. Protobuf with Buf and Confluent Schema Registry, one typed message per topic. Costs: code generation in both
   stacks, binary payloads need tooling to inspect, strict field-number discipline.
2. JSON with JSON Schema. Costs: weaker cross-language guarantees, larger payloads, drift is easier.
3. Avro with Schema Registry. Strong evolution rules, but weaker TypeScript ergonomics than Protobuf.
4. One wrapping envelope message with a oneof for all events. Rejected: every consumer would need to understand
   every event and it fights per-topic registry subjects.

## Decision

Protobuf schemas in `contracts/`, linted and checked for breaking changes by Buf in CI, registered in Schema
Registry with the default per-topic subject strategy. Each topic carries its own typed message whose first field is
a shared `EventMetadata`. Trace context travels in Kafka headers. Only backward-compatible changes within a
version; a breaking change creates a `v2` topic.

## Consequences

- Easier: precise compatibility checks, generated types on both sides, safe independent deploys.
- Harder: the Node-side Schema Registry serde is the riskiest Phase 0 step; we time-box it to half a day and, if
  blocked, write down what failed before changing course.
- Validate by: the Phase 0 round trip, then a deliberate breaking change that CI must reject.
