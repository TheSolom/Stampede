import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';

@Module({
    imports: [PaymentsModule],
    controllers: [BookingsController],
    providers: [BookingsService],
    exports: [BookingsService],
})
// oxlint-disable-next-line typescript/no-extraneous-class
export class BookingsModule {}
