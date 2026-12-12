import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** `services/booking-naive/.env` regardless of the process working directory. */
export const BOOKING_ENV_FILE = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../..',
    '.env',
);

function requiredInt(min: number, max?: number) {
    return z.preprocess(
        (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
        max === undefined
            ? z.coerce.number().int().min(min)
            : z.coerce.number().int().min(min).max(max),
    );
}

/**
 * The single booking-service environment schema.
 *
 * `ConfigModule.forRoot({ validationSchema: EnvSchema })` validates it during
 * bootstrap; standalone scripts reuse it directly with `EnvSchema.parse`.
 */
export const EnvSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    BOOKING_PORT: requiredInt(1, 65535),
    BOOKING_DATABASE_URL: z.string().min(1),
    DB_POOL_MAX: requiredInt(1),
    ENABLE_DEV_SEED: z.enum(['true', 'false']),
    FAKE_PAYMENT_MIN_MS: requiredInt(0),
    FAKE_PAYMENT_MAX_MS: requiredInt(0),
    FAKE_PAYMENT_FAILURE_RATE: z.preprocess(
        (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
        z.coerce.number().min(0).max(1),
    ),
    OTEL_SERVICE_NAME: z.string().min(1),
    OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(
        (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
        z.url().optional(),
    ),
});

export type BookingEnv = z.infer<typeof EnvSchema>;
