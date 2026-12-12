export type InvariantId = 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'I6';

export type InvariantStatus = 'PASS' | 'FAIL' | 'SKIP';

export interface InvariantViolation {
    key: string;
    detail: string;
    metadata?: Record<string, unknown>;
}

export interface InvariantResult {
    id: InvariantId;
    name: string;
    status: InvariantStatus;
    violations: InvariantViolation[];
    checkedCount?: number;
    skipReason?: string;
}

export interface DoubleSaleRow {
    eventId: string;
    seatId: string;
    soldCount: number;
    bookingIds: string[];
}

export interface UnfulfilledPaymentRow {
    paymentId: string;
    bookingId: string;
    bookingStatus: string | null;
    soldSeatCount: number;
}

export interface UnpaidBookingRow {
    bookingId: string;
}

export interface ExpiredHoldRow {
    eventId: string;
    seatId: string;
    heldBy: string | null;
    holdExpiresAt: string;
}

export interface LedgerImbalanceRow {
    txId: string;
    sumMinor: bigint;
}

export interface ProjectionDiffRow {
    key: string;
    detail: string;
}

export interface QueryResultLike {
    rows: unknown[];
}

export interface QueryConfigLike {
    text: string;
    [key: string]: unknown;
}

export interface PoolClientLike {
    query(query: string | QueryConfigLike, params?: unknown[]): Promise<QueryResultLike>;
    release(): void;
}

export interface PoolLike {
    connect(): Promise<PoolClientLike>;
    end(): Promise<void>;
}

export type PoolFactory = (connectionString: string) => PoolLike;
