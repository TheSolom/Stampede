import { z } from 'zod';

export const PG_BIGINT_MAX = 9223372036854775807n;

export const DecimalMinorStringSchema = z
    .string()
    .max(19, 'Exceeds PostgreSQL signed BIGINT digit length (19)')
    .regex(/^(0|[1-9]\d*)$/, 'Must be a canonical non-negative integer decimal string')
    .pipe(
        z.string().refine((value) => BigInt(value) <= PG_BIGINT_MAX, {
            message: 'Exceeds PostgreSQL signed BIGINT maximum (9223372036854775807)',
        }),
    );
