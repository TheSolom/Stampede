import { randomUUID } from 'node:crypto';
import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import type { RequestWithId } from '../../common/interfaces/request-with-id.js';
import { BookingsService } from './bookings.service.js';
import type { BookingResponseDto, CreateBookingInput } from './bookings.dto.js';
import { CreateBookingSchema } from './bookings.schema.js';

@Controller('bookings')
export class BookingsController {
    constructor(@Inject(BookingsService) private readonly bookingsService: BookingsService) {}

    @Post()
    @HttpCode(HttpStatus.CREATED)
    async createBooking(
        @Body({ schema: CreateBookingSchema }) body: CreateBookingInput,
        @Req() req: RequestWithId,
    ): Promise<BookingResponseDto> {
        return this.bookingsService.createBooking(body, req.requestId ?? randomUUID());
    }
}
