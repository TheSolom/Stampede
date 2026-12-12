import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config.js';
import { runInvariantChecks, runReadOnlySnapshot } from './runner.js';
import type { PoolClientLike, PoolLike, QueryConfigLike } from './types.js';

function createMockPool(handler: (sql: string, params?: unknown[]) => { rows: unknown[] }) {
    const executedSql: string[] = [];
    const client: PoolClientLike = {
        query: vi.fn(async (query: string | QueryConfigLike, params?: unknown[]) => {
            const sql = typeof query === 'string' ? query : query.text;
            executedSql.push(sql.trim());
            return handler(sql, params);
        }),
        release: vi.fn(),
    };
    const pool: PoolLike = {
        connect: vi.fn(async () => client),
        end: vi.fn(async () => {}),
    };
    return { pool, client, executedSql };
}

describe('loadConfig', () => {
    it('loads injected env and cli flags without global process.env coupling', () => {
        const cfg = loadConfig(
            {
                BOOKING_DATABASE_URL: 'postgresql://user:pass@localhost:5433/test_booking',
                HOLD_GRACE_SECONDS: '15',
            },
            ['--json'],
        );

        expect(cfg.bookingDatabaseUrl).toBe('postgresql://user:pass@localhost:5433/test_booking');
        expect(cfg.holdGraceSeconds).toBe(15);
        expect(cfg.json).toBe(true);
        expect(cfg.paymentDatabaseUrl).toBeUndefined();
        expect(cfg.catalogDatabaseUrl).toBeUndefined();
    });
});

describe('runReadOnlySnapshot', () => {
    it('runs all queries on one client inside REPEATABLE READ READ ONLY and commits', async () => {
        const { pool, client, executedSql } = createMockPool(() => ({ rows: [] }));

        const result = await runReadOnlySnapshot(pool, async (c) => {
            await c.query('SELECT 1');
            await c.query('SELECT 2');
            return 'ok';
        });

        expect(result).toBe('ok');
        expect(pool.connect).toHaveBeenCalledTimes(1);
        expect(executedSql).toEqual([
            'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
            'SELECT 1',
            'SELECT 2',
            'COMMIT',
        ]);
        expect(client.release).toHaveBeenCalledTimes(1);
    });

    it('rolls back and releases the client when a query fails', async () => {
        const { pool, client, executedSql } = createMockPool((sql) => {
            if (sql.includes('BOOM')) {
                throw new Error('query exploded');
            }
            return { rows: [] };
        });

        await expect(
            runReadOnlySnapshot(pool, async (c) => {
                await c.query('SELECT BOOM');
            }),
        ).rejects.toThrow('query exploded');

        expect(executedSql).toEqual([
            'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
            'SELECT BOOM',
            'ROLLBACK',
        ]);
        expect(client.release).toHaveBeenCalledTimes(1);
    });
});

describe('runInvariantChecks', () => {
    it('executes booking checks in REPEATABLE READ READ ONLY, uses b.status IS NULL for I2, skips I4/I5/I6 when absent, and closes pool', async () => {
        const { pool, executedSql } = createMockPool((sql) => {
            if (sql.includes('to_regclass')) {
                return {
                    rows: [
                        {
                            seats_tbl: 'seats',
                            bookings_tbl: 'bookings',
                            booking_seats_tbl: 'booking_seats',
                            payments_tbl: 'payments',
                        },
                    ],
                };
            }
            if (sql.includes('array_agg')) {
                // Drizzle selects with rowMode "array"; fields are in selection order.
                return { rows: [['e-1', 'SEC-A-R01-S01', 2, ['b-1', 'b-2']]] };
            }
            if (sql.includes('from "payments"')) {
                return { rows: [['p-1', 'b-3', 'confirmed', 0]] };
            }
            if (sql.includes('from "bookings"')) {
                return { rows: [] };
            }
            if (sql.includes('information_schema.columns')) {
                return { rows: [{ present: false }] };
            }
            return { rows: [] };
        });

        const createPool = vi.fn(() => pool);

        const results = await runInvariantChecks(
            {
                bookingDatabaseUrl: 'postgresql://injected:5432/booking',
                holdGraceSeconds: 0,
                json: false,
            },
            createPool,
        );

        expect(createPool).toHaveBeenCalledWith('postgresql://injected:5432/booking');
        expect(executedSql[0]).toBe('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        expect(executedSql.some((s) => s.includes('"bookings"."status" is null'))).toBe(true);
        expect(executedSql.at(-1)).toBe('COMMIT');
        expect(pool.end).toHaveBeenCalledTimes(1);

        const byId = Object.fromEntries(results.map((r) => [r.id, r]));
        expect(byId.I1?.status).toBe('FAIL');
        expect(byId.I2?.status).toBe('FAIL');
        expect(byId.I3?.status).toBe('PASS');
        expect(byId.I4?.status).toBe('SKIP');
        expect(byId.I5?.status).toBe('SKIP');
        expect(byId.I6?.status).toBe('SKIP');
    });

    it('fails loudly when required booking tables are missing and always closes pool on error', async () => {
        const { pool } = createMockPool((sql) => {
            if (sql.includes('to_regclass')) {
                return {
                    rows: [
                        {
                            seats_tbl: null,
                            bookings_tbl: null,
                            booking_seats_tbl: null,
                            payments_tbl: null,
                        },
                    ],
                };
            }
            return { rows: [] };
        });

        const results = await runInvariantChecks(
            {
                bookingDatabaseUrl: 'postgresql://injected:5432/booking',
                holdGraceSeconds: 0,
                json: false,
            },
            () => pool,
        );

        expect(pool.end).toHaveBeenCalledTimes(1);
        expect(results.find((r) => r.id === 'I1')?.status).toBe('FAIL');
    });

    it('closes pool in finally even when snapshot throws', async () => {
        const { pool, client } = createMockPool((sql) => {
            if (sql.includes('to_regclass')) {
                throw new Error('connection dropped');
            }
            return { rows: [] };
        });

        await expect(
            runInvariantChecks(
                {
                    bookingDatabaseUrl: 'postgresql://injected:5432/booking',
                    holdGraceSeconds: 0,
                    json: false,
                },
                () => pool,
            ),
        ).rejects.toSatisfy(
            (error: unknown) =>
                error instanceof Error &&
                error.cause instanceof Error &&
                error.cause.message === 'connection dropped',
        );

        expect(client.release).toHaveBeenCalledTimes(1);
        expect(pool.end).toHaveBeenCalledTimes(1);
    });
});
