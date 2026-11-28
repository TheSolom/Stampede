# Stampede: Phase 0 checklist (week 1)

Goal: both builders have a running local stack, a shared contract, a CI pipeline that is green, and one message
round-tripping between a NestJS service and a Java service. Exit criteria are at the bottom.

## Session 1: decide together (about 90 minutes, before any code)

- [x] Domain confirmed: ticketing. Project name confirmed: Stampede (ADR-0012).
- [x] Language split confirmed: A builds in NestJS, B in Java. Service assignment (A: gateway and booking;
      B: payment and catalog) is proposed: confirm it together.
- [x] `docs/problem-statement.md` is filled in as a draft: review the business rules, design load and SLO numbers.
- [x] `docs/event-storm.md` is filled in as a draft, including a refund path added to the contracts. Walk it
      together on a whiteboard or Miro, challenge the contracts, then freeze v1.
- [ ] Settle the open design questions in `docs/event-storm.md` (each has a proposed default).
- [ ] Review ADRs 0001 to 0011 together and move each from proposed to accepted or change it.

## Setup: each builder on their own machine (1 to 2 hours)

- [ ] `git clone`, then `mise install`, then `cp .env.example .env`.
- [ ] `task up`. If an image fails to pull, fix its tag in `.env`; the tags are best-known, not verified.
- [ ] `task topics` then `task smoke`. All six checks should PASS.
- [ ] `task up:obs` and open Grafana on port 3000.
- [ ] Measure memory with `docker stats` (core and obs) and record it, plus final image tags and tool versions,
      in a new `versions.md`.
- [ ] `task lint` (Buf lint, format check, breaking check). The breaking check needs a `main` branch with the
      contracts already committed, so commit the scaffold to `main` first.
- [ ] Install the git hooks: `lefthook install`.

## Service skeletons

Do these in parallel after the setup above works.

### Builder A: NestJS services (gateway and booking)

```bash
cd services
pnpm dlx @nestjs/cli@latest new gateway --package-manager pnpm --skip-git
pnpm dlx @nestjs/cli@latest new booking --package-manager pnpm --skip-git
cd ..
```

- [ ] Add a `GET /health` endpoint to each and check it responds.
- [ ] Add dependencies to `booking`: `@confluentinc/kafka-javascript`, `@bufbuild/protobuf`, plus OpenTelemetry
      (`@opentelemetry/sdk-node`, `@opentelemetry/auto-instrumentations-node`, OTLP exporter).
- [ ] Wire OpenTelemetry to `http://localhost:4318` and confirm a trace for `/health` appears in Grafana.
- [ ] Generate TypeScript from the contracts (`task gen`) and import `EventPublished` in `booking`.

### Builder B: Spring Boot services (payment and catalog)

Generate each project from start.spring.io (web UI is fine): Gradle with Kotlin DSL, Java 25, the latest
Spring Boot 4.2.x, then add these dependencies: Spring Web, Actuator, Spring for Apache Kafka, Spring Data JPA,
PostgreSQL Driver, Flyway Migration, Validation, OpenTelemetry. Unzip into `services/payment` and `services/catalog`.

- [ ] Confirm `/actuator/health` responds in both.
- [ ] Point Flyway and the datasource at the `payment` and `catalog` databases using the per-service roles from
      `platform/compose/init-databases.sql`.
- [ ] Wire OpenTelemetry to `http://localhost:4318` and confirm a trace appears in Grafana.
- [ ] Generate Java from the contracts (`task gen`) and add the output as a source folder in `catalog`.
- [ ] Day-one check for the plan's open question: does Resilience4j's Spring Boot starter work with Spring Boot
      4? If not, plan to use its programmatic API.

## The Phase 0 round trip (the real exit test)

Goal: Catalog (Java) publishes `EventPublished` to `catalog.event.published.v1`, Booking (NestJS) consumes it and
logs the decoded message, and both appear under one trace ID in Grafana.

- [ ] Step 1, raw Protobuf: encode with `protobuf-java` in Catalog and decode with `@bufbuild/protobuf` in
      Booking, no Schema Registry yet. Pass `traceparent` in Kafka headers and extract it on the consumer side.
      This isolates the two hardest unknowns (cross-language Protobuf and trace propagation) from Schema Registry.
- [ ] Step 2, Schema Registry: switch both sides to Confluent's Protobuf serializer and deserializer. Expect this
      to be the fiddliest step, especially on the Node side. Time-box it to half a day; if it is still blocked,
      write an ADR describing what failed and decide deliberately rather than drifting.
- [ ] Delete the demo code once it works; real handlers come in Phase 2.

## Exit criteria

- [ ] `task up`, `task topics` and `task smoke` pass on both machines from a clean clone.
- [ ] CI is green on a pull request: contracts job and compose-smoke job.
- [ ] Both services in each stack expose a health endpoint and send traces to Grafana.
- [ ] One message round-trips Java to NestJS through Kafka with a single shared trace ID.
- [ ] `docs/problem-statement.md` is filled in and `docs/event-storm.md` questions are resolved or ticketed.
- [ ] ADRs 0001 (Kafka) and 0002 (Protobuf plus Schema Registry) are reviewed and accepted by both builders.
- [ ] `versions.md` records tool versions, image tags and the measured memory budget.

## Known unknowns to resolve on day one

- Whether every image tag in `.env.example` pulls (they are unverified).
- Whether the Confluent JS Protobuf serde works smoothly with protobuf-es generated types.
- Resilience4j and Spring Boot 4 compatibility.
- Whether `buf generate` remote plugins work behind your network (they need access to buf.build).
