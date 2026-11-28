# ADR-0009: One monorepo for both stacks

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

Two people and two stacks share contracts, compose files, CI, load tests, and the invariant checker. Keeping them
consistent matters more than independent release cycles.

## Options considered

1. Monorepo with path-filtered CI (Node with pnpm workspaces, Java with per-service Gradle builds).
2. One repo per service plus a contracts repo. Costs: version skew, duplicated CI, harder cross-service changes.

## Decision

Monorepo. CI uses path filters; a contracts change builds everything.

## Consequences

- Easier: atomic cross-service changes, one place for the plan, one command surface (Taskfile).
- Harder: CI configuration must filter well, and tooling must tolerate two ecosystems side by side.
- Validate by: CI duration staying reasonable and cross-stack PRs merging in one change.
