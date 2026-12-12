import { Module } from '@nestjs/common';
import { FakePaymentService } from './fake-payment.service.js';

@Module({
    providers: [FakePaymentService],
    exports: [FakePaymentService],
})
// oxlint-disable-next-line typescript/no-extraneous-class
export class PaymentsModule {}
