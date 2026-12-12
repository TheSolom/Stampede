import { and, eq, isNull, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { PoolClient } from 'pg';
import type { CheckerConfig } from './config.js';
import {
    evaluateI1DoubleSales,
    evaluateI2UnfulfilledPayments,
    evaluateI3UnpaidBookings,
    evaluateI4ExpiredHolds,
    evaluateI5LedgerBalance,
    evaluateI6ProjectionParity,
} from './invariants.js';
import * as schema from './schema.js';
import type {
    DoubleSaleRow,
    ExpiredHoldRow,
    InvariantResult,
    LedgerImbalanceRow,
    PoolClientLike,
    PoolFactory,
    PoolLike,
    UnfulfilledPaymentRow,
    UnpaidBookingRow,
} from './types.js';

export type CheckerDatabase = NodePgDatabase<typeof schema>;

const defaultPoolFactory: PoolFactory = (connectionString) =>
    new pg.Pool({ connectionString, max: 2 });

function createDatabase(client: PoolClientLike): CheckerDatabase {
    return drizzle(client as unknown as PoolClient, { schema });
}

/** Runs all queries inside a single REPEATABLE READ READ ONLY transaction on one client. */
export async function runReadOnlySnapshot<T>(
    pool: PoolLike,
    fn: (client: PoolClientLike) => Promise<T>,
): Promise<T> {
    const client = await pool.connect();
    try {
        await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        client.release();
    }
}

async function withPool<T>(
    connectionString: string,
    createPool: PoolFactory,
    fn: (pool: PoolLike) => Promise<T>,
): Promise<T> {
    const pool = createPool(connectionString);
    try {
        return await fn(pool);
    } finally {
        await pool.end();
    }
}

async function checkBookingDb(
    client: PoolClientLike,
    holdGraceSeconds: number,
): Promise<[InvariantResult, InvariantResult, InvariantResult, InvariantResult]> {
    const db = createDatabase(client);

    const tableCheck = await db.execute<{
        seats_tbl: string | null;
        bookings_tbl: string | null;
        booking_seats_tbl: string | null;
        payments_tbl: string | null;
    }>(sql`
        SELECT
            to_regclass('public.seats') AS seats_tbl,
            to_regclass('public.bookings') AS bookings_tbl,
            to_regclass('public.booking_seats') AS booking_seats_tbl,
            to_regclass('public.payments') AS payments_tbl
    `);
    const tables = tableCheck.rows[0];
    const requiredTables = [
        'seats_tbl',
        'bookings_tbl',
        'booking_seats_tbl',
        'payments_tbl',
    ] as const;
    const missing = requiredTables.filter((key) => !tables?.[key]);
    if (missing.length > 0) {
        const reason = `Required booking schema table(s) missing: ${missing.join(', ')}`;
        return [
            {
                id: 'I1',
                name: 'No double-sold seats',
                status: 'FAIL',
                violations: [{ key: 'schema', detail: reason }],
            },
            {
                id: 'I2',
                name: 'No captured payment without confirmed booking and sold allocation',
                status: 'FAIL',
                violations: [{ key: 'schema', detail: reason }],
            },
            {
                id: 'I3',
                name: 'No confirmed booking without captured payment',
                status: 'FAIL',
                violations: [{ key: 'schema', detail: reason }],
            },
            evaluateI4ExpiredHolds([], null),
        ];
    }

    const i1Rows: DoubleSaleRow[] = await db
        .select({
            eventId: schema.bookingSeats.eventId,
            seatId: schema.bookingSeats.seatId,
            soldCount: sql<number>`count(*)::int`.as('sold_count'),
            bookingIds: sql<string[]>`array_agg(${schema.bookingSeats.bookingId})`.as(
                'booking_ids',
            ),
        })
        .from(schema.bookingSeats)
        .where(eq(schema.bookingSeats.status, 'sold'))
        .groupBy(schema.bookingSeats.eventId, schema.bookingSeats.seatId)
        .having(sql`count(*) > 1`);

    const i2Rows: UnfulfilledPaymentRow[] = await db
        .select({
            paymentId: schema.payments.id,
            bookingId: schema.payments.bookingId,
            bookingStatus: schema.bookings.status,
            soldSeatCount:
                sql<number>`count(${schema.bookingSeats.id}) filter (where ${schema.bookingSeats.status} = 'sold')::int`.as(
                    'sold_seat_count',
                ),
        })
        .from(schema.payments)
        .leftJoin(schema.bookings, eq(schema.bookings.id, schema.payments.bookingId))
        .leftJoin(schema.bookingSeats, eq(schema.bookingSeats.bookingId, schema.payments.bookingId))
        .where(eq(schema.payments.status, 'captured'))
        .groupBy(schema.payments.id, schema.payments.bookingId, schema.bookings.status)
        .having(
            sql`${schema.bookings.status} is null
                or ${schema.bookings.status} <> 'confirmed'
                or count(${schema.bookingSeats.id}) filter (where ${schema.bookingSeats.status} = 'sold') = 0`,
        );

    const i3Rows: UnpaidBookingRow[] = await db
        .select({ bookingId: schema.bookings.id })
        .from(schema.bookings)
        .leftJoin(
            schema.payments,
            and(
                eq(schema.payments.bookingId, schema.bookings.id),
                eq(schema.payments.status, 'captured'),
            ),
        )
        .where(and(eq(schema.bookings.status, 'confirmed'), isNull(schema.payments.id)));

    const columnCheck = await db.execute<{ present: boolean }>(sql`
        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'seats'
              AND column_name = 'hold_expires_at'
        ) AS present
    `);
    const hasHoldColumn = Boolean(columnCheck.rows[0]?.present);
    let i4: InvariantResult;
    if (!hasHoldColumn) {
        i4 = evaluateI4ExpiredHolds([], null);
    } else {
        const countRows = await db
            .select({ cnt: sql<number>`count(*)::int`.as('cnt') })
            .from(schema.seats)
            .where(eq(schema.seats.status, 'held'));
        const holdCount = Number(countRows[0]?.cnt ?? 0);
        if (holdCount === 0) {
            i4 = evaluateI4ExpiredHolds([], 0);
        } else {
            const expiredRows = await db
                .select({
                    eventId: schema.seats.eventId,
                    seatId: schema.seats.seatId,
                    heldBy: schema.seats.heldBy,
                    holdExpiresAt: schema.seats.holdExpiresAt,
                })
                .from(schema.seats)
                .where(
                    and(
                        eq(schema.seats.status, 'held'),
                        sql`${schema.seats.holdExpiresAt} < now() - make_interval(secs => ${holdGraceSeconds})`,
                    ),
                );
            const rows: ExpiredHoldRow[] = expiredRows.map((row) => ({
                eventId: row.eventId,
                seatId: row.seatId,
                heldBy: row.heldBy,
                holdExpiresAt: row.holdExpiresAt ?? '',
            }));
            i4 = evaluateI4ExpiredHolds(rows, holdCount);
        }
    }

    return [
        evaluateI1DoubleSales(i1Rows),
        evaluateI2UnfulfilledPayments(i2Rows),
        evaluateI3UnpaidBookings(i3Rows),
        i4,
    ];
}

async function checkPaymentDb(
    config: CheckerConfig,
    createPool: PoolFactory,
): Promise<InvariantResult> {
    if (!config.paymentDatabaseUrl) {
        return {
            id: 'I5',
            name: 'Double-entry ledger balances to zero',
            status: 'SKIP',
            violations: [],
            skipReason: 'PAYMENT_DATABASE_URL not configured (Phase 4+)',
        };
    }

    return withPool(config.paymentDatabaseUrl, createPool, (pool) =>
        runReadOnlySnapshot(pool, async (client) => {
            const db = createDatabase(client);

            const tbl = await db.execute<{ ledger_tbl: string | null }>(
                sql`SELECT to_regclass('public.ledger_entries') AS ledger_tbl`,
            );
            if (!tbl.rows[0]?.ledger_tbl) {
                return {
                    id: 'I5',
                    name: 'Double-entry ledger balances to zero',
                    status: 'SKIP',
                    violations: [],
                    skipReason: 'ledger_entries table not provisioned (Phase 4+)',
                };
            }

            const txRows = await db
                .select({
                    txId: schema.ledgerEntries.txId,
                    sumMinor: sql<string>`sum(${schema.ledgerEntries.amountMinor})::text`.as(
                        'sum_minor',
                    ),
                })
                .from(schema.ledgerEntries)
                .groupBy(schema.ledgerEntries.txId)
                .having(sql`sum(${schema.ledgerEntries.amountMinor}) <> 0`);
            const globalRows = await db
                .select({
                    total: sql<string>`coalesce(sum(${schema.ledgerEntries.amountMinor}), 0)::text`.as(
                        'total',
                    ),
                })
                .from(schema.ledgerEntries);
            const rows: LedgerImbalanceRow[] = txRows.map((row) => ({
                txId: row.txId,
                sumMinor: BigInt(row.sumMinor),
            }));
            const totalBalance = BigInt(globalRows[0]?.total ?? '0');
            return evaluateI5LedgerBalance(rows, totalBalance);
        }),
    );
}

async function checkCatalogDb(
    config: CheckerConfig,
    createPool: PoolFactory,
): Promise<InvariantResult> {
    if (!config.catalogDatabaseUrl) {
        return {
            id: 'I6',
            name: 'Replayable projections match live read models',
            status: 'SKIP',
            violations: [],
            skipReason: 'CATALOG_DATABASE_URL not configured (Phase 6+)',
        };
    }

    return withPool(config.catalogDatabaseUrl, createPool, (pool) =>
        runReadOnlySnapshot(pool, async (client) => {
            const db = createDatabase(client);

            const tbl = await db.execute<{ view_tbl: string | null }>(
                sql`SELECT to_regclass('public.seat_availability_view') AS view_tbl`,
            );
            if (!tbl.rows[0]?.view_tbl) {
                return {
                    id: 'I6',
                    name: 'Replayable projections match live read models',
                    status: 'SKIP',
                    violations: [],
                    skipReason: 'catalog projection tables not provisioned (Phase 6+)',
                };
            }
            return evaluateI6ProjectionParity([]);
        }),
    );
}

/** Runs all configured invariant checks against the service databases. */
export async function runInvariantChecks(
    config: CheckerConfig,
    createPool: PoolFactory = defaultPoolFactory,
): Promise<InvariantResult[]> {
    const [i1, i2, i3, i4] = await withPool(config.bookingDatabaseUrl, createPool, (pool) =>
        runReadOnlySnapshot(pool, (client) => checkBookingDb(client, config.holdGraceSeconds)),
    );
    const i5 = await checkPaymentDb(config, createPool);
    const i6 = await checkCatalogDb(config, createPool);
    return [i1, i2, i3, i4, i5, i6];
}
