# Event storm: Stampede booking flow

Status: filled-in draft from 2026-11-28. Challenge it in the Phase 0 session, then freeze contracts v1.
Items marked (proposed) are my default answers, not agreed decisions.

## Timeline of the happy path

1. User joins the queue (JoinQueue) -> admitted -> receives an admission token.
2. User requests seats (CreateBooking, with idempotency key).
3. Booking holds the seats -> SeatsHeld.
4. Booking asks Payment to authorize (AuthorizePayment) -> PaymentAuthorized.
5. Booking asks Payment to capture (CapturePayment) -> PaymentCaptured.
6. Booking marks seats sold -> BookingConfirmed, TicketIssued.
7. Catalog updates read models; Gateway pushes the seat change to browsers over SSE.

## Events (past-tense facts) and who emits them

| Event                                                                    | Emitted by | Consumed by                |
| ------------------------------------------------------------------------ | ---------- | -------------------------- |
| EventPublished                                                           | Catalog    | Booking, Catalog read side |
| SeatMapDefined                                                           | Catalog    | Booking (seeds seats)      |
| SeatsHeld                                                                | Booking    | Catalog read side, Gateway |
| SeatsReleased (reason: expired, payment failed, cancelled, saga timeout) | Booking    | Catalog read side, Gateway |
| BookingConfirmed                                                         | Booking    | Catalog read side, Gateway |
| BookingCancelled                                                         | Booking    | Catalog read side          |
| TicketIssued                                                             | Booking    | Gateway                    |
| PaymentAuthorized                                                        | Payment    | Booking                    |
| PaymentFailed                                                            | Payment    | Booking                    |
| PaymentCaptured                                                          | Payment    | Booking                    |
| PaymentVoided                                                            | Payment    | Booking                    |
| PaymentRefunded                                                          | Payment    | Booking                    |

Added during this storm: PaymentRefunded and the RefundPayment command, because capture can succeed while the
booking can no longer be confirmed (for example the hold expired after capture). Without a refund path, invariant
I2 can be violated. HoldExpired is not a separate event: it is SeatsReleased with reason HOLD_EXPIRED.

## Commands (imperatives)

| Command                                                      | Sent by                   | Handled by |
| ------------------------------------------------------------ | ------------------------- | ---------- |
| JoinQueue, GetQueueStatus                                    | Browser                   | Gateway    |
| CreateBooking, CancelBooking                                 | Browser (through Gateway) | Booking    |
| AuthorizePayment, CapturePayment, VoidPayment, RefundPayment | Booking (saga)            | Payment    |
| PublishEvent (seed or admin endpoint)                        | Operator                  | Catalog    |

## Aggregates (consistency boundaries)

- Seat (Booking): identified by (event_id, seat_id); states available, held, sold; carries a version for
  optimistic concurrency. All hold and sell transitions are conditional updates.
- Booking and Saga (Booking): identified by booking_id; the saga instance holds state, deadline, and payment_id.
- Payment (Payment, event-sourced): identified by payment_id; its event stream is the source of truth, ledger
  entries are derived within the same transaction.
- Event and SeatMap (Catalog): identified by event_id; the only place seat prices and layout are defined.

## Read models (CQRS projections, rebuildable by replay)

- EventListingView (Catalog): searchable event list with seats-available counts.
- SeatAvailabilityView (Catalog, Redis fast copy): seat status per event for the live map.
- Queue and admission state (Gateway, Redis only): not event-sourced, intentionally ephemeral.

## Policies (when X happens, do Y)

| When                                     | Then                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| SeatsHeld                                | Booking sends AuthorizePayment                                             |
| PaymentAuthorized                        | Booking moves saga to CAPTURING and sends CapturePayment                   |
| PaymentCaptured                          | Booking marks seats sold, emits BookingConfirmed and TicketIssued          |
| PaymentFailed (before capture)           | Booking releases holds, emits SeatsReleased and BookingCancelled           |
| Capture fails after authorization        | Booking sends VoidPayment, releases holds                                  |
| Hold cannot be confirmed after capture   | Booking sends RefundPayment, releases holds, cancels booking               |
| Saga deadline passes                     | Sweeper moves the saga to COMPENSATING (void or refund depending on state) |
| Hold TTL passes with no booking activity | Expiry job releases the seat and emits SeatsReleased                       |
| Any duplicate message                    | Inbox dedupe by meta.event_id makes it a no-op                             |

## External systems and actors

- Mock payment provider: owned by Payment; configurable latency, timeouts, 5xx, duplicate callbacks, and the
  authorize-succeeded-but-response-lost case.
- Browser and k6: the only clients. Operator: seeds events through the Catalog admin endpoint or a seed script.

## Failure paths to walk through (each needs an automated test)

1. Payment declined or times out: holds released, booking cancelled.
2. Authorized but capture fails: void, release.
3. Hold expires mid-saga: saga aborts, any authorization voided.
4. Capture succeeded but the booking cannot be confirmed: refund, release.
5. Duplicate command or event: second delivery is a no-op.
6. Booking crashes mid-saga: resumes from persisted state; sweeper completes or compensates.
7. Out-of-order delivery: handlers check saga state and ignore stale events.
8. Poison message: lands in the DLQ with metadata; replay tool reprocesses it.

## Hot spots and risks spotted

- A hot partition for the sale-open event if seat events are keyed only by event_id (see question 3).
- Payment retries must never create a second authorization: the payment_id doubles as the provider idempotency key.
- Saga deadline versus hold TTL ordering is easy to get wrong; it is encoded as a business rule and tested.
- Booking owns the saga and the waiting-room load lives in Gateway: both are Builder A. Revisit the split after Phase 2.

## Open design questions and proposed answers

1. Who generates the payment ID, and when? (proposed) Booking generates a UUID at saga start and sends it in
   AuthorizePayment; Payment uses it as the stream ID and the provider idempotency key.
2. Is capture immediate or deferred? (proposed) Immediate after authorization; deferred capture adds a timer and
   no new concept we need.
3. Seat-event partition key? (proposed) event_id to start, with 6 partitions; if Phase 5 shows a hot partition,
   switch to event_id plus section. Recorded as ADR-0006.
4. Hold TTL and saga deadline? (proposed) 5 minutes and 3 minutes; no authorization with under 60 seconds of hold left.
5. What does the user see when the saga cancels a booking? (proposed) The gateway pushes an SSE message with a
   reason code: payment declined, payment timed out, hold expired, or seat unavailable. No internal detail leaks.
6. Who issues the ticket? (proposed) Booking, as part of confirming the booking; TicketIssued is a fact other
   services may react to, not a separate service.
7. Who seeds events and seat maps? (proposed) Catalog owns them and publishes EventPublished and SeatMapDefined;
   Booking builds its seat inventory from SeatMapDefined, so there is no shared database.
8. Should users be allowed to cancel a confirmed booking? (proposed) Out of scope for v1; CancelBooking applies
   only before confirmation.
