import {
    bigint,
    foreignKey,
    integer,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uuid,
} from 'drizzle-orm/pg-core';
import { SeatStatus } from '../../modules/seats/seat-status.js';

export const events = pgTable('events', {
    id: uuid('id').primaryKey(),
    name: text('name').notNull(),
    totalSeats: integer('total_seats').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const seats = pgTable(
    'seats',
    {
        eventId: uuid('event_id')
            .notNull()
            .references(() => events.id),
        seatId: text('seat_id').notNull(),
        section: text('section').notNull(),
        rowLabel: text('row_label').notNull(),
        seatNumber: text('seat_number').notNull(),
        priceMinor: bigint('price_minor', { mode: 'bigint' }).notNull(),
        currency: text('currency').notNull().default('USD'),
        status: text('status').$type<SeatStatus>().notNull().default(SeatStatus.Available),
        soldToBookingId: uuid('sold_to_booking_id'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [primaryKey({ columns: [table.eventId, table.seatId] })],
);

export const bookings = pgTable('bookings', {
    id: uuid('id').primaryKey(),
    eventId: uuid('event_id')
        .notNull()
        .references(() => events.id),
    userId: uuid('user_id').notNull(),
    status: text('status').notNull(),
    totalAmountMinor: bigint('total_amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull().default('USD'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Intentionally NO uniqueness constraint on (event_id, seat_id) in Phase 1
// so concurrent bookings can expose the naive double-booking race.
export const bookingSeats = pgTable(
    'booking_seats',
    {
        id: uuid('id').primaryKey(),
        bookingId: uuid('booking_id')
            .notNull()
            .references(() => bookings.id),
        eventId: uuid('event_id').notNull(),
        seatId: text('seat_id').notNull(),
        status: text('status').notNull(),
    },
    (table) => [
        foreignKey({
            name: 'booking_seats_event_seat_fk',
            columns: [table.eventId, table.seatId],
            foreignColumns: [seats.eventId, seats.seatId],
        }),
    ],
);

export const payments = pgTable('payments', {
    id: uuid('id').primaryKey(),
    bookingId: uuid('booking_id')
        .notNull()
        .references(() => bookings.id),
    userId: uuid('user_id').notNull(),
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    currency: text('currency').notNull().default('USD'),
    status: text('status').notNull(),
    latencyMs: integer('latency_ms').notNull(),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
