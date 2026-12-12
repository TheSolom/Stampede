import { describe, expect, it } from 'vitest';
import { SeedEventSchema } from './events.schema.js';

describe('SeedEventSchema', () => {
    it('validates SeedEventSchema defaults and decimal string priceMinor', () => {
        const parsed = SeedEventSchema.parse({});
        expect(parsed.seatCount).toBe(300);
        expect(parsed.priceMinor).toBe('5000');
        expect(SeedEventSchema.safeParse({ priceMinor: 5000 }).success).toBe(false);
    });
});
