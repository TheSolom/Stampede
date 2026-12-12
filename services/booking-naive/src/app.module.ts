import { Module } from '@nestjs/common';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { DatabaseModule } from './core/database/database.module.js';
import { EventsModule } from './modules/events/events.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { SeatsModule } from './modules/seats/seats.module.js';

@Module({
    imports: [DatabaseModule, BookingsModule, EventsModule, SeatsModule, HealthModule],
})
// oxlint-disable-next-line typescript/no-extraneous-class
export class AppModule {}
