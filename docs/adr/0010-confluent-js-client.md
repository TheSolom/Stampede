# ADR-0010: Confluent JS Kafka client instead of Nest's built-in Kafka transport

Status: accepted
Date: 2026-12-07
Deciders: Islam and Abdo (confirm together)

## Context

The outbox and inbox patterns need explicit control over offset commits, retries, and pausing. Nest's built-in
Kafka microservice transport is built on kafkajs and abstracts offsets away.

## Options considered

1. `@confluentinc/kafka-javascript` (librdkafka-based, maintained by Confluent) behind our own thin
   MessagingModule.
2. kafkajs directly. Familiar API, but sparse maintenance.
3. Nest's Kafka transport. Convenient, but hides what we need to control.

## Decision

Use the Confluent client through its KafkaJS-compatible API, wrapped in a small MessagingModule shared by Gateway
and Booking.

## Consequences

- Easier: manual offsets, a path to Schema Registry serdes from the same vendor, active maintenance.
- Harder: we write the consumer plumbing (retry topics, DLQ, shutdown) ourselves, which is the point of the exercise.
- Validate by: the Phase 0 round trip and the Phase 3 duplicate-delivery and crash tests.
