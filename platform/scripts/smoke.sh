#!/usr/bin/env bash
# Phase 0 first-boot checks (or: task smoke). Exits non-zero if any check fails.
set -uo pipefail
COMPOSE="docker compose -f platform/compose/docker-compose.yml"
fail=0
pass() { echo "PASS  $1"; }
bad() { echo "FAIL  $1"; fail=1; }

if $COMPOSE exec -T kafka /opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server kafka:9092 > /dev/null 2>&1; then
  pass "kafka broker answers"; else bad "kafka broker answers"; fi

if curl -sf http://localhost:8081/subjects > /dev/null; then
  pass "schema registry answers"; else bad "schema registry answers"; fi

wal=$($COMPOSE exec -T postgres psql -U postgres -tAc 'SHOW wal_level' 2> /dev/null | tr -d '[:space:]')
if [ "$wal" = "logical" ]; then pass "postgres wal_level is logical"; else bad "postgres wal_level is logical (got: $wal)"; fi

dbs=$($COMPOSE exec -T postgres psql -U postgres -tAc "SELECT count(*) FROM pg_database WHERE datname IN ('booking','payment','catalog')" 2> /dev/null | tr -d '[:space:]')
if [ "$dbs" = "3" ]; then pass "service databases exist"; else bad "service databases exist (found: $dbs)"; fi

if $COMPOSE exec -T redis valkey-cli ping 2> /dev/null | grep -q PONG; then
  pass "redis answers"; else bad "redis answers"; fi

if $COMPOSE exec -T kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server kafka:9092 --list 2> /dev/null | grep -q 'booking--seat-held-v1'; then
  pass "topics created (run: task topics)"; else bad "topics created (run: task topics)"; fi

exit $fail
