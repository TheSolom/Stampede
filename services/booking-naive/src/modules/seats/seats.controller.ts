import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { SeatsService } from './seats.service.js';
import type { ListSeatsQuery, ListSeatsResponseDto } from './seats.dto.js';
import { ListSeatsQuerySchema } from './seats.schema.js';

@Controller('events')
export class SeatsController {
    constructor(@Inject(SeatsService) private readonly seatsService: SeatsService) {}

    @Get(':eventId/seats')
    async listSeats(
        @Param('eventId', new ParseUUIDPipe()) eventId: string,
        @Query({ schema: ListSeatsQuerySchema }) query: ListSeatsQuery,
    ): Promise<ListSeatsResponseDto> {
        return this.seatsService.listSeats(eventId, query.status);
    }
}
