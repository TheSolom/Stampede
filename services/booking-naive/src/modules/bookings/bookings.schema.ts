import { z } from 'zod';

export const CreateBookingSchema = z.object({
    eventId: z.uuid(),
    userId: z.uuid(),
    seatIds: z
        .array(z.string().min(1))
        .min(1)
        .max(6)
        .refine((ids) => new Set(ids).size === ids.length, 'seatIds must be unique'),
});
