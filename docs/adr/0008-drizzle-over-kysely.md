# ADR-0008: Drizzle instead of Kysely on the Node side

Status: accepted
Date: 2026-12-07
Deciders: Islam and Abdo (confirm together)

## Context

Booking, the inbox/outbox helpers in `libs/messaging-node`, and the invariant checker need precise control over
transactions, conditional updates, `FOR UPDATE SKIP LOCKED`, and optimistic versioning. Heavy ORMs that hide SQL make
those mechanics harder to reason about and test.

## Options considered

1. Drizzle (`drizzle-orm` with `pg` and `drizzle-kit`): SQL-first TypeScript query builder and schema-as-code, supports
   explicit transactions, row-locking clauses (`.for('update', { skipLocked: true })`), and raw `sql` templates, with
   `drizzle-kit` for SQL migrations.
2. Kysely with `pg` and `kysely-codegen`: typed query builder, close to SQL, built-in migrator, requires database-first
   codegen to stay in sync.
3. TypeORM: familiar decorators, but more implicit behavior and unit-of-work magic.
4. Prisma: strong DX for CRUD, but a poor fit for row locking and fine-grained transaction control.

## Decision

Use Drizzle (`drizzle-orm` over `pg` via `drizzle-orm/node-postgres`, with `drizzle-kit` for migrations and
`@nestjs/drizzle` for NestJS DI wiring in `services/booking`) across all Node-side Postgres packages (`services/booking`,
`libs/messaging-node`, and `platform/checker`). Decided by Islam on 2026-12-07; Kysely was removed in favor of
Drizzle's schema-as-code workflow and zero-codegen type inference.

## Consequences

- Easier: explicit SQL-like queries, predictable transactions, TypeScript schema-as-code without a separate codegen step,
  and straightforward mapping to the Java side's hand-written SQL.
- Harder: less active-record scaffolding than a traditional ORM, and schema changes must be kept aligned between
  Drizzle schemas/migrations and any SQL read by the Java services.
- Validate by: the idempotent inbox/outbox helpers and conditional-update hold code staying short, type-safe, and
  testable.
