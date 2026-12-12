import { randomUUID } from 'node:crypto';
import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Inject,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';
import type { RequestWithId } from '../../common/interfaces/request-with-id.js';
import { SeedGuard } from '../../common/guards/seed.guard.js';
import { EventsService } from './events.service.js';
import type { SeedEventInput, SeedEventResponseDto } from './events.dto.js';
import { SeedEventSchema } from './events.schema.js';

@Controller('events')
export class EventsController {
    constructor(@Inject(EventsService) private readonly eventsService: EventsService) {}

    @Post('seed')
    @UseGuards(SeedGuard)
    @HttpCode(HttpStatus.CREATED)
    async seedEvent(
        @Body({ schema: SeedEventSchema }) body: SeedEventInput,
        @Req() req: RequestWithId,
    ): Promise<SeedEventResponseDto> {
        return this.eventsService.seedEvent(body, req.requestId ?? randomUUID());
    }
}
