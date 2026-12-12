import { randomInt, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BookingEnv } from '../../core/config/env.js';
import type { ChargeInput, ChargeResult } from './fake-payment.dto.js';
import type { SimulatedOutcome } from './fake-payment.types.js';

/** Pure in-process fake payment simulator with zero database access. */
@Injectable()
export class FakePaymentService {
    private testBarrier: (() => Promise<void>) | null = null;
    private testOutcome: SimulatedOutcome | null = null;

    constructor(private readonly config: ConfigService<BookingEnv, true>) {}

    setTestBarrier(barrier: (() => Promise<void>) | null): void {
        this.testBarrier = barrier;
    }

    setTestOutcome(outcome: SimulatedOutcome | null): void {
        this.testOutcome = outcome;
    }

    async charge(_input: ChargeInput): Promise<ChargeResult> {
        const minMs = this.config.get('FAKE_PAYMENT_MIN_MS', { infer: true });
        const maxMs = this.config.get('FAKE_PAYMENT_MAX_MS', { infer: true });
        const low = Math.max(0, Math.min(minMs, maxMs));
        const high = Math.max(low, maxMs);
        const latencyMs = low === high ? low : randomInt(low, high + 1);

        if (this.testBarrier) {
            await this.testBarrier();
        }

        if (latencyMs > 0) {
            await new Promise<void>((resolve) => setTimeout(resolve, latencyMs));
        }

        const failureRate = this.config.get('FAKE_PAYMENT_FAILURE_RATE', { infer: true });
        const status: SimulatedOutcome =
            this.testOutcome ?? (Math.random() < failureRate ? 'failed' : 'captured');

        if (status === 'failed') {
            return {
                paymentId: randomUUID(),
                status: 'failed',
                latencyMs,
                failureReason: 'simulated_decline',
            };
        }

        return {
            paymentId: randomUUID(),
            status: 'captured',
            latencyMs,
        };
    }
}
