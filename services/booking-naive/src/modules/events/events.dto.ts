import type { z } from 'zod';
import type { SeedEventSchema } from './events.schema.js';

export type SeedEventInput = z.infer<typeof SeedEventSchema>;

export interface SeedEventResponseDto {
    eventId: string;
    name: string;
    totalSeats: number;
    priceMinor: string;
    currency: string;
    seatIds: string[];
}
