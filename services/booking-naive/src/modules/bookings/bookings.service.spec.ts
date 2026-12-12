import {
    ConflictException,
    HttpException,
    InternalServerErrorException,
    NotFoundException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLogSink } from '../../core/logging/logging.js';
import { FakePaymentService } from '../payments/fake-payment.service.js';
import { createTestConfig } from '../../test/config.js';
import { BookingsService } from './bookings.service.js';

function createMockDb(seatRows: Array<Record<string, unknown>>, txShouldThrow = false) {
    const insertedTables: string[] = [];
    const updatedTables: string[] = [];

    const tx = {
        insert: vi.fn((table: { [key: symbol]: string }) => ({
            values: vi.fn(async () => {
                const name = String((table as Record<symbol, unknown>)[Symbol.for('drizzle:Name')]);
                insertedTables.push(name);
            }),
        })),
        update: vi.fn((table: { [key: symbol]: string }) => ({
            set: vi.fn(() => ({
                where: vi.fn(async () => {
                    const name = String(
                        (table as Record<symbol, unknown>)[Symbol.for('drizzle:Name')],
                    );
                    updatedTables.push(name);
                }),
            })),
        })),
    };

    const db = {
        select: vi.fn(() => ({
            from: vi.fn(() => ({
                where: vi.fn(async () => seatRows),
            })),
        })),
        transaction: vi.fn(async (cb: (trx: typeof tx) => Promise<void>) => {
            await cb(tx);
            if (txShouldThrow) {
                throw new Error('simulated commit failure');
            }
        }),
    };

    return { db, insertedTables, updatedTables };
}

describe('BookingsService', () => {
    const fakePayment = new FakePaymentService(createTestConfig());
    const baseDto = {
        eventId: '11111111-1111-4111-8111-111111111111',
        userId: '22222222-2222-4222-8222-222222222222',
        seatIds: ['SEC-A-R01-S01'],
    };

    afterEach(() => {
        fakePayment.setTestBarrier(null);
        fakePayment.setTestOutcome(null);
        setLogSink(null);
    });

    it('throws 404 when a requested seat does not exist and never calls payment', async () => {
        const { db } = createMockDb([]);
        const chargeSpy = vi.spyOn(fakePayment, 'charge');
        const service = new BookingsService(db as never, fakePayment);

        await expect(service.createBooking(baseDto, 'req-1')).rejects.toBeInstanceOf(
            NotFoundException,
        );
        expect(chargeSpy).not.toHaveBeenCalled();
    });

    it('throws 409 when a requested seat is not available and never calls payment', async () => {
        const { db } = createMockDb([
            {
                eventId: baseDto.eventId,
                seatId: 'SEC-A-R01-S01',
                priceMinor: 5000n,
                currency: 'USD',
                status: 'sold',
            },
        ]);
        const chargeSpy = vi.spyOn(fakePayment, 'charge');
        const service = new BookingsService(db as never, fakePayment);

        await expect(service.createBooking(baseDto, 'req-2')).rejects.toBeInstanceOf(
            ConflictException,
        );
        expect(chargeSpy).not.toHaveBeenCalled();
    });

    it('throws 422 before payment when valid seat prices sum past PG_BIGINT_MAX', async () => {
        const { db } = createMockDb([
            {
                eventId: baseDto.eventId,
                seatId: 'SEC-A-R01-S01',
                priceMinor: 5000000000000000000n,
                currency: 'USD',
                status: 'available',
            },
            {
                eventId: baseDto.eventId,
                seatId: 'SEC-A-R01-S02',
                priceMinor: 5000000000000000000n,
                currency: 'USD',
                status: 'available',
            },
        ]);
        const chargeSpy = vi.spyOn(fakePayment, 'charge');
        const service = new BookingsService(db as never, fakePayment);

        await expect(
            service.createBooking(
                { ...baseDto, seatIds: ['SEC-A-R01-S01', 'SEC-A-R01-S02'] },
                'req-422',
            ),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        expect(chargeSpy).not.toHaveBeenCalled();
        expect(db.transaction).not.toHaveBeenCalled();
    });

    it('persists failed booking and failed payment without booking_seats or seat updates on 402', async () => {
        fakePayment.setTestOutcome('failed');

        const { db, insertedTables, updatedTables } = createMockDb([
            {
                eventId: baseDto.eventId,
                seatId: 'SEC-A-R01-S01',
                priceMinor: 5000n,
                currency: 'USD',
                status: 'available',
            },
        ]);
        const service = new BookingsService(db as never, fakePayment);

        await expect(service.createBooking(baseDto, 'req-402')).rejects.toBeInstanceOf(
            HttpException,
        );
        expect(insertedTables).toEqual(['bookings', 'payments']);
        expect(updatedTables).toEqual([]);
    });

    it('returns 201 with decimal-string totalAmountMinor and persists all 4 writes in one tx', async () => {
        fakePayment.setTestOutcome('captured');

        const { db, insertedTables, updatedTables } = createMockDb([
            {
                eventId: baseDto.eventId,
                seatId: 'SEC-A-R01-S01',
                priceMinor: 5000n,
                currency: 'USD',
                status: 'available',
            },
            {
                eventId: baseDto.eventId,
                seatId: 'SEC-A-R01-S02',
                priceMinor: 5000n,
                currency: 'USD',
                status: 'available',
            },
        ]);
        const service = new BookingsService(db as never, fakePayment);

        const res = await service.createBooking(
            { ...baseDto, seatIds: ['SEC-A-R01-S01', 'SEC-A-R01-S02'] },
            'req-201',
        );
        expect(res.status).toBe('confirmed');
        expect(res.totalAmountMinor).toBe('10000');
        expect(typeof res.totalAmountMinor).toBe('string');
        expect(insertedTables).toEqual(['bookings', 'payments', 'booking_seats']);
        expect(updatedTables).toEqual(['seats']);
    });

    it('logs correlated simulated payment and persistence failure and throws 500 on tx error', async () => {
        fakePayment.setTestOutcome('captured');

        const logs: Array<Record<string, unknown>> = [];
        setLogSink((line) => logs.push(JSON.parse(line) as Record<string, unknown>));

        const { db } = createMockDb(
            [
                {
                    eventId: baseDto.eventId,
                    seatId: 'SEC-A-R01-S01',
                    priceMinor: 5000n,
                    currency: 'USD',
                    status: 'available',
                },
            ],
            true,
        );
        const service = new BookingsService(db as never, fakePayment);

        await expect(service.createBooking(baseDto, 'req-500')).rejects.toBeInstanceOf(
            InternalServerErrorException,
        );

        const simLog = logs.find((l) => l.event === 'booking.payment_simulated');
        const failLog = logs.find((l) => l.event === 'booking.persistence_failed');
        expect(simLog).toBeDefined();
        expect(failLog).toBeDefined();
        expect(simLog?.requestId).toBe('req-500');
        expect(failLog?.requestId).toBe('req-500');
        expect(failLog?.bookingId).toBe(simLog?.bookingId);
        expect(failLog?.paymentId).toBe(simLog?.paymentId);
    });
});
