import { z } from 'zod';
import { SeatStatus } from './seat-status.js';

export const ListSeatsQuerySchema = z.object({
    status: z.enum([SeatStatus.Available, SeatStatus.Sold]).optional(),
});
