import type {
    DoubleSaleRow,
    ExpiredHoldRow,
    InvariantResult,
    InvariantViolation,
    LedgerImbalanceRow,
    ProjectionDiffRow,
    UnfulfilledPaymentRow,
    UnpaidBookingRow,
} from './types.js';

/** Evaluates I1: a seat is never sold to two buyers. */
export function evaluateI1DoubleSales(rows: DoubleSaleRow[]): InvariantResult {
    const violations: InvariantViolation[] = rows.map((row) => ({
        key: `${row.eventId}:${row.seatId}`,
        detail: `Seat ${row.seatId} in event ${row.eventId} sold ${row.soldCount} times`,
        metadata: {
            eventId: row.eventId,
            seatId: row.seatId,
            soldCount: row.soldCount,
            bookingIds: row.bookingIds,
        },
    }));

    return {
        id: 'I1',
        name: 'No double-sold seats',
        status: violations.length === 0 ? 'PASS' : 'FAIL',
        violations,
    };
}

/** Evaluates I2: every captured payment has a confirmed booking and sold seat allocation. */
export function evaluateI2UnfulfilledPayments(rows: UnfulfilledPaymentRow[]): InvariantResult {
    const violations: InvariantViolation[] = rows.map((row) => {
        let detail: string;
        if (row.bookingStatus === null) {
            detail = `Captured payment ${row.paymentId} references missing booking ${row.bookingId}`;
        } else if (row.bookingStatus !== 'confirmed') {
            detail = `Captured payment ${row.paymentId} has booking ${row.bookingId} in status '${row.bookingStatus}'`;
        } else {
            detail = `Captured payment ${row.paymentId} has confirmed booking ${row.bookingId} with 0 sold booking_seats allocations`;
        }

        return {
            key: row.paymentId,
            detail,
            metadata: {
                paymentId: row.paymentId,
                bookingId: row.bookingId,
                bookingStatus: row.bookingStatus,
                soldSeatCount: row.soldSeatCount,
            },
        };
    });

    return {
        id: 'I2',
        name: 'No captured payment without confirmed booking and sold allocation',
        status: violations.length === 0 ? 'PASS' : 'FAIL',
        violations,
    };
}

/** Evaluates I3: every confirmed booking has a captured payment. */
export function evaluateI3UnpaidBookings(rows: UnpaidBookingRow[]): InvariantResult {
    const violations: InvariantViolation[] = rows.map((row) => ({
        key: row.bookingId,
        detail: `Confirmed booking ${row.bookingId} has no captured payment`,
        metadata: { bookingId: row.bookingId },
    }));

    return {
        id: 'I3',
        name: 'No confirmed booking without captured payment',
        status: violations.length === 0 ? 'PASS' : 'FAIL',
        violations,
    };
}

/** Evaluates I4: holds always expire; reports SKIP when no hold columns or records exist. */
export function evaluateI4ExpiredHolds(
    rows: ExpiredHoldRow[],
    holdCount: number | null,
): InvariantResult {
    if (holdCount === null || holdCount === 0) {
        return {
            id: 'I4',
            name: 'No expired holds still marked held',
            status: 'SKIP',
            violations: [],
            skipReason:
                holdCount === null
                    ? 'hold_expires_at column not present in schema'
                    : 'no active hold records to evaluate',
        };
    }

    const violations: InvariantViolation[] = rows.map((row) => ({
        key: `${row.eventId}:${row.seatId}`,
        detail: `Seat ${row.seatId} in event ${row.eventId} still held past ${row.holdExpiresAt}`,
        metadata: {
            eventId: row.eventId,
            seatId: row.seatId,
            heldBy: row.heldBy,
            holdExpiresAt: row.holdExpiresAt,
        },
    }));

    return {
        id: 'I4',
        name: 'No expired holds still marked held',
        status: violations.length === 0 ? 'PASS' : 'FAIL',
        violations,
        checkedCount: holdCount,
    };
}

/** Evaluates I5: ledger entries sum to zero per transaction and overall. */
export function evaluateI5LedgerBalance(
    rows: LedgerImbalanceRow[],
    totalBalance: bigint,
): InvariantResult {
    const violations: InvariantViolation[] = rows.map((row) => ({
        key: row.txId,
        detail: `Ledger transaction ${row.txId} sums to ${row.sumMinor.toString()} (expected 0)`,
        metadata: { txId: row.txId, sumMinor: row.sumMinor.toString() },
    }));

    if (totalBalance !== 0n) {
        violations.push({
            key: 'global',
            detail: `Global ledger balance is ${totalBalance.toString()} (expected 0)`,
            metadata: { totalBalance: totalBalance.toString() },
        });
    }

    return {
        id: 'I5',
        name: 'Double-entry ledger balances to zero',
        status: violations.length === 0 ? 'PASS' : 'FAIL',
        violations,
    };
}

/** Evaluates I6: replaying any event stream reproduces the same read models. */
export function evaluateI6ProjectionParity(diffs: ProjectionDiffRow[]): InvariantResult {
    const violations: InvariantViolation[] = diffs.map((diff) => ({
        key: diff.key,
        detail: diff.detail,
    }));

    return {
        id: 'I6',
        name: 'Replayable projections match live read models',
        status: violations.length === 0 ? 'PASS' : 'FAIL',
        violations,
    };
}

/** Returns true if any invariant reported FAIL. */
export function hasFailures(results: InvariantResult[]): boolean {
    return results.some((result) => result.status === 'FAIL');
}

/** Formats invariant check results as human-readable text or JSON. */
export function formatReport(results: InvariantResult[], json = false): string {
    if (json) {
        return JSON.stringify(
            {
                passed: !hasFailures(results),
                results,
            },
            null,
            2,
        );
    }

    const lines: string[] = [];
    for (const result of results) {
        let suffix = '';
        if (result.status === 'SKIP' && result.skipReason) {
            suffix = ` (${result.skipReason})`;
        } else if (result.status === 'FAIL') {
            suffix = ` (${result.violations.length} violation(s))`;
        }

        lines.push(`${result.status.padEnd(4)} ${result.id}: ${result.name}${suffix}`);

        for (const violation of result.violations) {
            lines.push(`  - [${violation.key}] ${violation.detail}`);
        }
    }
    return lines.join('\n');
}
