import type { z } from 'zod';
import { SeatStatus } from './seat-status.js';
import type { ListSeatsQuerySchema } from './seats.schema.js';

export type ListSeatsQuery = z.infer<typeof ListSeatsQuerySchema>;

export interface SeatDto {
    seatId: string;
    section: string;
    rowLabel: string;
    seatNumber: string;
    priceMinor: string;
    currency: string;
    status: SeatStatus;
}

export interface ListSeatsResponseDto {
    eventId: string;
    total: number;
    available: number;
    sold: number;
    seats: SeatDto[];
}
