import { describe, expect, it } from 'vitest';
import { CreateBookingSchema } from './bookings.schema.js';

describe('CreateBookingSchema', () => {
    it('validates CreateBookingSchema 1..6 unique seatIds', () => {
        const valid = {
            eventId: '11111111-1111-4111-8111-111111111111',
            userId: '22222222-2222-4222-8222-222222222222',
            seatIds: ['SEC-A-R01-S01'],
        };
        expect(CreateBookingSchema.safeParse(valid).success).toBe(true);
        expect(CreateBookingSchema.safeParse({ ...valid, seatIds: [] }).success).toBe(false);
        expect(
            CreateBookingSchema.safeParse({
                ...valid,
                seatIds: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'],
            }).success,
        ).toBe(false);
        expect(
            CreateBookingSchema.safeParse({
                ...valid,
                seatIds: ['SEC-A-R01-S01', 'SEC-A-R01-S01'],
            }).success,
        ).toBe(false);
    });
});
