# booking (NestJS, Builder A)

Seat inventory, holds, the booking saga orchestrator, the transactional outbox and the idempotent inbox.
Phase 0: generate with `pnpm dlx @nestjs/cli@latest new booking --package-manager pnpm --skip-git` from `services/`,
add `GET /health`, wire OpenTelemetry, and be the consuming side of the round trip.
