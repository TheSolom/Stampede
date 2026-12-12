import { afterEach, describe, expect, it } from 'vitest';
import { createTestConfig } from '../../test/config.js';
import { FakePaymentService } from './fake-payment.service.js';

describe('FakePaymentService', () => {
    const service = new FakePaymentService(createTestConfig());

    afterEach(() => {
        service.setTestBarrier(null);
        service.setTestOutcome(null);
    });

    it('returns deterministic test outcomes when overridden', async () => {
        service.setTestOutcome('captured');
        const captured = await service.charge({
            bookingId: 'b-1',
            userId: 'u-1',
            amountMinor: 5000n,
            currency: 'USD',
        });
        expect(captured.status).toBe('captured');
        expect(captured.paymentId).toBeTruthy();

        service.setTestOutcome('failed');
        const failed = await service.charge({
            bookingId: 'b-2',
            userId: 'u-1',
            amountMinor: 5000n,
            currency: 'USD',
        });
        expect(failed.status).toBe('failed');
        expect(failed.failureReason).toBe('simulated_decline');
    });

    it('awaits test barrier before returning', async () => {
        service.setTestOutcome('captured');

        let releaseBarrier!: () => void;
        const barrierGate = new Promise<void>((resolve) => {
            releaseBarrier = resolve;
        });
        let reached = false;
        service.setTestBarrier(async () => {
            reached = true;
            await barrierGate;
        });

        const promise = service.charge({
            bookingId: 'b-3',
            userId: 'u-1',
            amountMinor: 5000n,
            currency: 'USD',
        });

        await Promise.resolve();
        expect(reached).toBe(true);
        releaseBarrier();
        const result = await promise;
        expect(result.status).toBe('captured');
    });
});
