#!/usr/bin/env bash
# Creates every topic with explicit settings (plan section 5.4). Idempotent.
# Usage: platform/kafka/create-topics.sh   (or: task topics)
# Retry and DLQ topics are created by the messaging libraries in Phase 3, not here.
set -euo pipefail

COMPOSE="docker compose -f platform/compose/docker-compose.yml"
RF="${REPLICATION_FACTOR:-1}" # 3 on a three-broker cluster

create() { # name partitions retention_ms
  local name="$1" partitions="$2" retention="$3"
  $COMPOSE exec -T kafka /opt/kafka/bin/kafka-topics.sh \
    --bootstrap-server kafka:9092 --create --if-not-exists \
    --topic "$name" --partitions "$partitions" --replication-factor "$RF" \
    --config retention.ms="$retention" --config cleanup.policy=delete \
    --config compression.type=producer
  echo "ok  $name  partitions=$partitions retention.ms=$retention"
}

FOREVER=-1           # event topics: replayable from offset zero (invariant I6)
SEVEN_DAYS=604800000 # command topics

# Catalog events
create catalog--event-published-v1        3 $FOREVER
create catalog--event-seat-map-defined-v1 3 $FOREVER

# Booking events
create booking--seat-held-v1              6 $FOREVER
create booking--seat-released-v1          6 $FOREVER
create booking--booking-confirmed-v1      6 $FOREVER
create booking--booking-cancelled-v1      6 $FOREVER
create booking--ticket-issued-v1          6 $FOREVER

# Payment commands (Booking -> Payment)
create payment--command-authorize-v1      3 $SEVEN_DAYS
create payment--command-capture-v1        3 $SEVEN_DAYS
create payment--command-void-v1           3 $SEVEN_DAYS
create payment--command-refund-v1         3 $SEVEN_DAYS

# Payment events (Payment -> Booking)
create payment--payment-authorized-v1     3 $FOREVER
create payment--payment-failed-v1         3 $FOREVER
create payment--payment-captured-v1       3 $FOREVER
create payment--payment-voided-v1         3 $FOREVER
create payment--payment-refunded-v1       3 $FOREVER
