import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
    it('returns ok for GET /health', () => {
        const controller = new HealthController({ execute: vi.fn() } as never);
        expect(controller.liveness()).toEqual({ status: 'ok', service: 'booking' });
    });

    it('returns ready when SELECT 1 succeeds', async () => {
        const execute = vi.fn(async () => ({ rows: [{ '?column?': 1 }] }));
        const controller = new HealthController({ execute } as never);

        await expect(controller.readiness()).resolves.toEqual({
            status: 'ready',
            service: 'booking',
        });
        expect(execute).toHaveBeenCalledTimes(1);
    });

    it('throws 503 ServiceUnavailableException when database check fails', async () => {
        const execute = vi.fn(async () => {
            throw new Error('pg down');
        });
        const controller = new HealthController({ execute } as never);

        await expect(controller.readiness()).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
});
