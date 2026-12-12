import type { ConfigService } from '@nestjs/config';
import type { BookingEnv } from '../core/config/env.js';

/** Minimal `ConfigService` double for unit tests that instantiate classes directly. */
export function createTestConfig(
    overrides: Partial<Record<keyof BookingEnv, unknown>> = {},
): ConfigService<BookingEnv, true> {
    const values: Partial<Record<keyof BookingEnv, unknown>> = {
        NODE_ENV: 'test',
        BOOKING_PORT: 3002,
        BOOKING_DATABASE_URL: 'postgresql://localhost:5432/booking',
        DB_POOL_MAX: 10,
        ENABLE_DEV_SEED: 'true',
        FAKE_PAYMENT_MIN_MS: 0,
        FAKE_PAYMENT_MAX_MS: 0,
        FAKE_PAYMENT_FAILURE_RATE: 0,
        OTEL_SERVICE_NAME: 'booking',
        OTEL_EXPORTER_OTLP_ENDPOINT: undefined,
        ...overrides,
    };
    return {
        get: (key: keyof BookingEnv) => values[key],
    } as unknown as ConfigService<BookingEnv, true>;
}
