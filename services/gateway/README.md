# gateway (NestJS, Builder A)

Public API, stub JWT auth, rate limiting, the virtual waiting room, and the live seat map over SSE.
Phase 0: generate with `pnpm dlx @nestjs/cli@latest new gateway --package-manager pnpm --skip-git` from `services/`,
add `GET /health`, and wire OpenTelemetry. See `docs/phase-0-checklist.md`.
