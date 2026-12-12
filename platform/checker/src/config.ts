import { z } from 'zod';

const EnvSchema = z.object({
    BOOKING_DATABASE_URL: z.string().min(1),
    PAYMENT_DATABASE_URL: z.string().min(1).optional(),
    CATALOG_DATABASE_URL: z.string().min(1).optional(),
    HOLD_GRACE_SECONDS: z.coerce.number().int().min(0).default(0),
});

export interface CheckerConfig {
    bookingDatabaseUrl: string;
    paymentDatabaseUrl?: string;
    catalogDatabaseUrl?: string;
    holdGraceSeconds: number;
    json: boolean;
}

/** Loads checker configuration from an injected environment map and argv list. */
export function loadConfig(
    env: Record<string, string | undefined> = process.env,
    argv: string[] = process.argv.slice(2),
): CheckerConfig {
    const parsed = EnvSchema.parse({
        BOOKING_DATABASE_URL: env.BOOKING_DATABASE_URL,
        PAYMENT_DATABASE_URL: env.PAYMENT_DATABASE_URL,
        CATALOG_DATABASE_URL: env.CATALOG_DATABASE_URL,
        HOLD_GRACE_SECONDS: env.HOLD_GRACE_SECONDS,
    });

    return {
        bookingDatabaseUrl: parsed.BOOKING_DATABASE_URL,
        paymentDatabaseUrl: parsed.PAYMENT_DATABASE_URL,
        catalogDatabaseUrl: parsed.CATALOG_DATABASE_URL,
        holdGraceSeconds: parsed.HOLD_GRACE_SECONDS,
        json: argv.includes('--json'),
    };
}
