import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../app.module.js';
import { configureBookingApp } from '../../core/app.setup.js';
import { bookingConfigModule } from '../../core/config/config.module.js';
import { runMigrations } from '../../core/database/migrate.js';
import { setLogSink } from '../../core/logging/logging.js';
import { FakePaymentService } from '../payments/fake-payment.service.js';
import { BookingsService } from './bookings.service.js';
import { DockerTestHelper, type StartedPostgres } from '../../test/docker-test-helper.js';

describe('BookingsService PostgreSQL persistence rollback integration (Testcontainers)', () => {
    let pgContainer: StartedPostgres | null = null;
    let app: INestApplication | null = null;
    let verifyPool: pg.Pool | null = null;
    let fakePaymentService: FakePaymentService | null = null;
    let bookingService: BookingsService | null = null;

    afterEach(() => {
        fakePaymentService?.setTestBarrier(null);
        fakePaymentService?.setTestOutcome(null);
        bookingService?.setTestAfterTxWriteHook(null);
        setLogSink(null);
        vi.unstubAllEnvs();
    });

    afterAll(async () => {
        try {
            if (app) {
                await app.close();
            }
        } finally {
            try {
                if (verifyPool) {
                    await verifyPool.end();
                }
            } finally {
                if (pgContainer) {
                    await pgContainer.container.stop();
                }
            }
        }
    });

    it('rolls back all 4 persistence writes on end-of-transaction failure after simulated capture', async () => {
        pgContainer = await DockerTestHelper.tryStartPostgresContainer();
        if (!pgContainer) {
            return;
        }

        const connectionUri = pgContainer.connectionUri;
        await runMigrations(connectionUri);
        verifyPool = new pg.Pool({ connectionString: connectionUri, max: 2 });

        vi.stubEnv('BOOKING_DATABASE_URL', connectionUri);
        vi.stubEnv('DB_POOL_MAX', '10');
        vi.stubEnv('NODE_ENV', 'test');
        vi.stubEnv('ENABLE_DEV_SEED', 'true');
        vi.stubEnv('FAKE_PAYMENT_MIN_MS', '0');
        vi.stubEnv('FAKE_PAYMENT_MAX_MS', '0');
        vi.stubEnv('FAKE_PAYMENT_FAILURE_RATE', '0');
        vi.stubEnv('BOOKING_PORT', '3002');
        vi.stubEnv('OTEL_SERVICE_NAME', 'booking');
        vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', '');

        const moduleRef = await Test.createTestingModule({
            imports: [bookingConfigModule(), AppModule],
        }).compile();

        app = moduleRef.createNestApplication({ logger: false });
        configureBookingApp(app);
        await app.listen(0);
        const baseUrl = await app.getUrl();

        const paymentSvc = moduleRef.get(FakePaymentService);
        const bookingSvc = moduleRef.get(BookingsService);
        fakePaymentService = paymentSvc;
        bookingService = bookingSvc;

        const seedRes = await fetch(`${baseUrl}/events/seed`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                name: 'Rollback Verification Event',
                seatCount: 1,
                priceMinor: '5000',
                currency: 'USD',
            }),
        });
        expect(seedRes.status).toBe(201);
        const seeded = (await seedRes.json()) as { eventId: string; seatIds: string[] };
        const seatId = seeded.seatIds[0]!;

        const logs: Array<Record<string, unknown>> = [];
        setLogSink((line) => logs.push(JSON.parse(line) as Record<string, unknown>));

        paymentSvc.setTestOutcome('captured');
        bookingSvc.setTestAfterTxWriteHook(() => {
            throw new Error('forced end-of-transaction DB failure');
        });

        const requestId = randomUUID();
        const res = await fetch(`${baseUrl}/bookings`, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                'x-request-id': requestId,
            },
            body: JSON.stringify({
                eventId: seeded.eventId,
                userId: randomUUID(),
                seatIds: [seatId],
            }),
        });

        expect(res.status).toBe(500);

        // Verify PostgreSQL rolled back every write inside the transaction.
        const bookingsCount = await verifyPool.query<{ cnt: number }>(
            'SELECT COUNT(*)::int AS cnt FROM bookings WHERE event_id = $1',
            [seeded.eventId],
        );
        expect(bookingsCount.rows[0]?.cnt).toBe(0);

        const paymentsCount = await verifyPool.query<{ cnt: number }>(
            'SELECT COUNT(*)::int AS cnt FROM payments',
        );
        expect(paymentsCount.rows[0]?.cnt).toBe(0);

        const bookingSeatsCount = await verifyPool.query<{ cnt: number }>(
            'SELECT COUNT(*)::int AS cnt FROM booking_seats WHERE event_id = $1',
            [seeded.eventId],
        );
        expect(bookingSeatsCount.rows[0]?.cnt).toBe(0);

        const seatRow = await verifyPool.query<{
            status: string;
            sold_to_booking_id: string | null;
        }>('SELECT status, sold_to_booking_id FROM seats WHERE event_id = $1 AND seat_id = $2', [
            seeded.eventId,
            seatId,
        ]);
        expect(seatRow.rows[0]?.status).toBe('available');
        expect(seatRow.rows[0]?.sold_to_booking_id).toBeNull();

        // Verify structured logs distinguish simulated capture from persistence failure with correlated IDs.
        const simLog = logs.find((l) => l.event === 'booking.payment_simulated');
        const failLog = logs.find((l) => l.event === 'booking.persistence_failed');
        expect(simLog).toBeDefined();
        expect(simLog?.paymentStatus).toBe('captured');
        expect(simLog?.requestId).toBe(requestId);
        expect(failLog).toBeDefined();
        expect(failLog?.level).toBe('error');
        expect(failLog?.requestId).toBe(requestId);
        expect(failLog?.bookingId).toBe(simLog?.bookingId);
        expect(failLog?.paymentId).toBe(simLog?.paymentId);
    }, 120_000);
});
