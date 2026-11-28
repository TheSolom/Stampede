# Stampede

Sell every seat once, no matter how big the crowd.

Stampede is a high-demand ticketing system built to learn advanced backend engineering with NestJS and Java:
microservices, Kafka, the transactional outbox, idempotent consumers, sagas, CQRS, event sourcing,
backpressure, resilience, and observability. The full plan lives in the shared plan document.

## Quick start

Prerequisites: Docker with Compose v2, and [mise](https://mise.jdx.dev) (or install Node 26, pnpm, Java 25,
buf, go-task, k6, lefthook and gitleaks yourself).

```bash
mise install              # pinned-ish toolchain for both machines
cp .env.example .env      # dev-only settings; never commit .env
task up                   # Kafka, Schema Registry, Kafka UI, Postgres, Redis
task topics               # create all topics with explicit settings
task smoke                # Phase 0 first-boot checks, all should PASS
task up:obs               # optional: Grafana stack on http://localhost:3000
```

Useful URLs: Kafka UI http://localhost:8080, Schema Registry http://localhost:8081, Grafana http://localhost:3000.
Run `task --list` for every command.

## Layout

```
contracts/    Protobuf schemas (source of truth for every message) and Buf config
services/     gateway, booking (NestJS)  |  payment, catalog (Spring Boot)
libs/         messaging-node, messaging-java: outbox, inbox, retry/DLQ helpers
platform/     compose files, Kafka topic script, k6 scenarios, invariant checker
docs/         problem statement, event storm, ADRs, phase checklists
```

## Rules of the road

- Contracts first: a schema change is a PR to `contracts/`, reviewed by every consuming owner.
- Every message handler is idempotent. Every concept ships with a failure demo.
- Pin exact versions in `versions.md` once the first boot works; Renovate manages updates after that.
- Start with `docs/phase-0-checklist.md`. The roadmap is in `docs/roadmap.md`.
- Naming: the product and repo are Stampede; `ticketing` is the technical namespace used in Protobuf packages and
  Kafka topic prefixes, so it stays stable if the product name ever changes.
