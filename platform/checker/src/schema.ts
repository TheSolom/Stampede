import { bigint, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Read-only view of the booking service tables used by the invariant checks. */
export const seats = pgTable(
    'seats',
    {
        eventId: uuid('event_id').notNull(),
        seatId: text('seat_id').notNull(),
        status: text('status').notNull(),
        // Added by the Phase 2 hold implementation; nullable until then.
        heldBy: uuid('held_by'),
        holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true, mode: 'string' }),
    },
    (table) => [primaryKey({ columns: [table.eventId, table.seatId] })],
);

export const bookings = pgTable('bookings', {
    id: uuid('id').primaryKey(),
    status: text('status').notNull(),
});

export const bookingSeats = pgTable('booking_seats', {
    id: uuid('id').primaryKey(),
    bookingId: uuid('booking_id').notNull(),
    eventId: uuid('event_id').notNull(),
    seatId: text('seat_id').notNull(),
    status: text('status').notNull(),
});

export const payments = pgTable('payments', {
    id: uuid('id').primaryKey(),
    bookingId: uuid('booking_id').notNull(),
    status: text('status').notNull(),
});

/** Read-only view of the payment service ledger table used by I5. */
export const ledgerEntries = pgTable('ledger_entries', {
    txId: text('tx_id').notNull(),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
});
