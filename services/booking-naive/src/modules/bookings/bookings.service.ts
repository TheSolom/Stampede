import { randomUUID } from 'node:crypto';
import {
    ConflictException,
    HttpException,
    Inject,
    Injectable,
    InternalServerErrorException,
    NotFoundException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { logEvent } from '../../core/logging/logging.js';
import { PG_BIGINT_MAX } from '../../common/money/decimal-minor.js';
import { bookings, bookingSeats, payments, seats } from '../../core/database/schema.js';
import * as schema from '../../core/database/schema.js';
import { FakePaymentService } from '../payments/fake-payment.service.js';
import { SeatStatus } from '../seats/seat-status.js';
import type { BookingResponseDto, CreateBookingInput } from './bookings.dto.js';

export type AfterTxWriteHook = () => void | Promise<void>;

@Injectable()
export class BookingsService {
    private testAfterTxWriteHook: AfterTxWriteHook | null = null;

    constructor(
        @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
        @Inject(FakePaymentService) private readonly fakePaymentService: FakePaymentService,
    ) {}

    /** Test-only hook invoked at the end of the persistence transaction right before commit. */
    setTestAfterTxWriteHook(hook: AfterTxWriteHook | null): void {
        this.testAfterTxWriteHook = hook;
    }

    async createBooking(dto: CreateBookingInput, requestId: string): Promise<BookingResponseDto> {
        const bookingId = randomUUID();
        logEvent('info', 'booking.requested', {
            requestId,
            bookingId,
            eventId: dto.eventId,
            seatIds: dto.seatIds,
        });

        // Deliberately naive Phase 1 read: unlocked SELECT outside the persistence transaction.
        const selectedSeats = await this.db
            .select()
            .from(seats)
            .where(and(eq(seats.eventId, dto.eventId), inArray(seats.seatId, dto.seatIds)));

        if (selectedSeats.length !== dto.seatIds.length) {
            throw new NotFoundException('One or more requested seats do not exist');
        }

        const unavailable = selectedSeats.filter((seat) => seat.status !== SeatStatus.Available);
        if (unavailable.length > 0) {
            throw new ConflictException(
                `Seats unavailable: ${unavailable.map((s) => s.seatId).join(', ')}`,
            );
        }

        let totalAmountMinor = 0n;
        for (const seat of selectedSeats) {
            totalAmountMinor += BigInt(seat.priceMinor);
        }
        if (totalAmountMinor > PG_BIGINT_MAX) {
            throw new UnprocessableEntityException(
                'Computed booking total exceeds PostgreSQL signed BIGINT maximum',
            );
        }

        const currency = selectedSeats[0]?.currency ?? 'USD';
        const payment = await this.fakePaymentService.charge({
            bookingId,
            userId: dto.userId,
            amountMinor: totalAmountMinor,
            currency,
            requestId,
        });

        logEvent('info', 'booking.payment_simulated', {
            requestId,
            bookingId,
            paymentId: payment.paymentId,
            paymentStatus: payment.status,
            latencyMs: payment.latencyMs,
        });

        if (payment.status === 'failed') {
            await this.db.transaction(async (tx) => {
                await tx.insert(bookings).values({
                    id: bookingId,
                    eventId: dto.eventId,
                    userId: dto.userId,
                    status: 'failed',
                    totalAmountMinor,
                    currency,
                });
                await tx.insert(payments).values({
                    id: payment.paymentId,
                    bookingId,
                    userId: dto.userId,
                    amountMinor: totalAmountMinor,
                    currency,
                    status: 'failed',
                    latencyMs: payment.latencyMs,
                    failureReason: payment.failureReason ?? 'simulated_decline',
                });
            });

            logEvent('warn', 'booking.persisted_failure', {
                requestId,
                bookingId,
                paymentId: payment.paymentId,
                bookingStatus: 'failed',
            });

            throw new HttpException(
                {
                    statusCode: 402,
                    bookingId,
                    paymentId: payment.paymentId,
                    status: 'failed',
                    reason: payment.failureReason ?? 'simulated_decline',
                },
                402,
            );
        }

        try {
            await this.db.transaction(async (tx) => {
                await tx.insert(bookings).values({
                    id: bookingId,
                    eventId: dto.eventId,
                    userId: dto.userId,
                    status: 'confirmed',
                    totalAmountMinor,
                    currency,
                });

                await tx.insert(payments).values({
                    id: payment.paymentId,
                    bookingId,
                    userId: dto.userId,
                    amountMinor: totalAmountMinor,
                    currency,
                    status: 'captured',
                    latencyMs: payment.latencyMs,
                });

                await tx.insert(bookingSeats).values(
                    dto.seatIds.map((seatId) => ({
                        id: randomUUID(),
                        bookingId,
                        eventId: dto.eventId,
                        seatId,
                        status: SeatStatus.Sold,
                    })),
                );

                await tx
                    .update(seats)
                    .set({ status: SeatStatus.Sold, soldToBookingId: bookingId })
                    .where(and(eq(seats.eventId, dto.eventId), inArray(seats.seatId, dto.seatIds)));

                if (this.testAfterTxWriteHook) {
                    await this.testAfterTxWriteHook();
                }
            });
        } catch (error) {
            logEvent('error', 'booking.persistence_failed', {
                requestId,
                bookingId,
                paymentId: payment.paymentId,
                simulatedPaymentStatus: 'captured',
                error: error instanceof Error ? error.message : String(error),
            });

            throw new InternalServerErrorException({
                statusCode: 500,
                bookingId,
                paymentId: payment.paymentId,
                message: 'Booking persistence failed after simulated payment capture',
            });
        }

        logEvent('info', 'booking.persisted_confirmed', {
            requestId,
            bookingId,
            paymentId: payment.paymentId,
            bookingStatus: 'confirmed',
        });

        return {
            bookingId,
            paymentId: payment.paymentId,
            eventId: dto.eventId,
            userId: dto.userId,
            seatIds: dto.seatIds,
            totalAmountMinor: totalAmountMinor.toString(),
            currency,
            status: 'confirmed',
        };
    }
}
