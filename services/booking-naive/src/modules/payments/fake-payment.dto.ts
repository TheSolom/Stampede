import type { SimulatedOutcome } from './fake-payment.types.js';

export interface ChargeInput {
    bookingId: string;
    userId: string;
    amountMinor: bigint;
    currency: string;
    requestId?: string;
}

export interface ChargeResult {
    paymentId: string;
    status: SimulatedOutcome;
    latencyMs: number;
    failureReason?: string;
}
