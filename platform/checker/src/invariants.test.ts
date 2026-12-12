import { describe, expect, it } from 'vitest';
import {
    evaluateI1DoubleSales,
    evaluateI2UnfulfilledPayments,
    evaluateI3UnpaidBookings,
    evaluateI4ExpiredHolds,
    evaluateI5LedgerBalance,
    evaluateI6ProjectionParity,
    formatReport,
    hasFailures,
} from './invariants.js';
import type { InvariantResult } from './types.js';

describe('invariant evaluators', () => {
    it('evaluates I1 double-sold seats', () => {
        const clean = evaluateI1DoubleSales([]);
        expect(clean.status).toBe('PASS');
        expect(clean.violations).toHaveLength(0);

        const dirty = evaluateI1DoubleSales([
            {
                eventId: '11111111-1111-1111-1111-111111111111',
                seatId: 'SEC-A-R01-S01',
                soldCount: 2,
                bookingIds: [
                    '22222222-2222-2222-2222-222222222222',
                    '33333333-3333-3333-3333-333333333333',
                ],
            },
        ]);
        expect(dirty.status).toBe('FAIL');
        expect(dirty.violations).toHaveLength(1);
        expect(dirty.violations[0]?.key).toContain('SEC-A-R01-S01');
    });

    it('evaluates I2 unfulfilled captured payments across all failure subcases', () => {
        const clean = evaluateI2UnfulfilledPayments([]);
        expect(clean.status).toBe('PASS');

        const dirty = evaluateI2UnfulfilledPayments([
            {
                paymentId: 'p-missing',
                bookingId: 'b-missing',
                bookingStatus: null,
                soldSeatCount: 0,
            },
            {
                paymentId: 'p-failed-booking',
                bookingId: 'b-failed',
                bookingStatus: 'failed',
                soldSeatCount: 0,
            },
            {
                paymentId: 'p-no-seat',
                bookingId: 'b-confirmed',
                bookingStatus: 'confirmed',
                soldSeatCount: 0,
            },
        ]);
        expect(dirty.status).toBe('FAIL');
        expect(dirty.violations).toHaveLength(3);
        expect(dirty.violations[0]?.detail).toContain('missing');
        expect(dirty.violations[1]?.detail).toContain('failed');
        expect(dirty.violations[2]?.detail).toContain('sold booking_seats');
    });

    it('evaluates I3 unpaid confirmed bookings', () => {
        expect(evaluateI3UnpaidBookings([]).status).toBe('PASS');

        const dirty = evaluateI3UnpaidBookings([{ bookingId: 'b-unpaid' }]);
        expect(dirty.status).toBe('FAIL');
        expect(dirty.violations[0]?.key).toBe('b-unpaid');
    });

    it('evaluates I4 expired holds with SKIP when no hold records or columns exist', () => {
        const skippedNull = evaluateI4ExpiredHolds([], null);
        expect(skippedNull.status).toBe('SKIP');

        const skippedZero = evaluateI4ExpiredHolds([], 0);
        expect(skippedZero.status).toBe('SKIP');

        const passed = evaluateI4ExpiredHolds([], 3);
        expect(passed.status).toBe('PASS');
        expect(passed.checkedCount).toBe(3);

        const failed = evaluateI4ExpiredHolds(
            [
                {
                    eventId: 'e-1',
                    seatId: 'SEC-A-R01-S01',
                    heldBy: 'b-1',
                    holdExpiresAt: '2026-12-07T10:00:00.000Z',
                },
            ],
            3,
        );
        expect(failed.status).toBe('FAIL');
        expect(failed.violations).toHaveLength(1);
    });

    it('evaluates I5 ledger balance per transaction and overall', () => {
        expect(evaluateI5LedgerBalance([], 0n).status).toBe('PASS');

        const txImbalance = evaluateI5LedgerBalance([{ txId: 'tx-1', sumMinor: 500n }], 0n);
        expect(txImbalance.status).toBe('FAIL');

        const globalImbalance = evaluateI5LedgerBalance([], -100n);
        expect(globalImbalance.status).toBe('FAIL');
    });

    it('evaluates I6 projection parity', () => {
        expect(evaluateI6ProjectionParity([]).status).toBe('PASS');

        const mismatch = evaluateI6ProjectionParity([
            {
                key: 'event:1',
                detail: 'live available 10 != rebuilt 9',
            },
        ]);
        expect(mismatch.status).toBe('FAIL');
    });

    it('detects failures and formats text and JSON reports', () => {
        const passing: InvariantResult[] = [
            evaluateI1DoubleSales([]),
            evaluateI4ExpiredHolds([], null),
        ];
        expect(hasFailures(passing)).toBe(false);
        expect(formatReport(passing, false)).toContain('PASS');
        expect(formatReport(passing, false)).toContain('SKIP');

        const failing: InvariantResult[] = [
            ...passing,
            evaluateI3UnpaidBookings([{ bookingId: 'b-1' }]),
        ];
        expect(hasFailures(failing)).toBe(true);

        const parsed = JSON.parse(formatReport(failing, true)) as {
            passed: boolean;
            results: InvariantResult[];
        };
        expect(parsed.passed).toBe(false);
        expect(parsed.results).toHaveLength(3);
    });
});
