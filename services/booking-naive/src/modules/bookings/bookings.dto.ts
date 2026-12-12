import type { z } from 'zod';
import type { CreateBookingSchema } from './bookings.schema.js';

export type CreateBookingInput = z.infer<typeof CreateBookingSchema>;

export interface BookingResponseDto {
    bookingId: string;
    paymentId: string;
    eventId: string;
    userId: string;
    seatIds: string[];
    totalAmountMinor: string;
    currency: string;
    status: 'confirmed';
}
