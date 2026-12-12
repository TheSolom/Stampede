import { Module } from '@nestjs/common';
import { SeedGuard } from '../../common/guards/seed.guard.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

@Module({
    controllers: [EventsController],
    providers: [EventsService, SeedGuard],
})
// oxlint-disable-next-line typescript/no-extraneous-class
export class EventsModule {}
