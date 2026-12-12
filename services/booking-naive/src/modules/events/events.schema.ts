import { z } from 'zod';
import { DecimalMinorStringSchema } from '../../common/money/decimal-minor.js';

export const SeedEventSchema = z.object({
    eventId: z.uuid().optional(),
    name: z.string().min(1).max(200).default('Stampede Baseline Event'),
    seatCount: z.number().int().min(1).max(20000).default(300),
    priceMinor: DecimalMinorStringSchema.default('5000'),
    currency: z.string().length(3).default('USD'),
});
