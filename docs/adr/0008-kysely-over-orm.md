# ADR-0008: Kysely instead of an ORM on the Node side

Status: proposed
Date: 2026-11-28
Deciders: Islam and Abdo (confirm together)

## Context

Booking needs precise control over transactions, conditional updates, `FOR UPDATE SKIP LOCKED`, and optimistic
versioning. Abstractions that hide SQL make those mechanics harder to reason about and test.

## Options considered

1. Kysely with `pg`: typed query builder, close to SQL, built-in migrator.
2. Drizzle: similar philosophy, good TypeScript support, supports row locking clauses.
3. TypeORM: familiar decorators, but more implicit behavior.
4. Prisma: strong DX for CRUD, but a poor fit for locking and fine-grained transaction control.

## Decision

Kysely with `kysely-codegen`. Revisit Drizzle if Kysely proves awkward; both are acceptable.

## Consequences

- Easier: explicit SQL, predictable transactions, easy mapping to the Java side's hand-written SQL.
- Harder: less scaffolding than an ORM, more manual mapping code.
- Validate by: the idempotent handler and conditional-update hold code staying short and testable.
