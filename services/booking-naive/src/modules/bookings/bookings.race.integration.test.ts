import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { runInvariantChecks } from '../../../../../platform/checker/src/runner.js';
import { AppModule } from '../../app.module.js';
import { configureBookingApp } from '../../core/app.setup.js';
import { bookingConfigModule } from '../../core/config/config.module.js';
import { runMigrations } from '../../core/database/migrate.js';
import { FakePaymentService } from '../payments/fake-payment.service.js';
import { BookingsService } from './bookings.service.js';
import { DockerTestHelper, type StartedPostgres } from '../../test/docker-test-helper.js';

describe('BookingsService HTTP race integration (Testcontainers)', () => {
    let pgContainer: StartedPostgres | null = null;
    let app: INestApplication | null = null;
    let verifyPool: pg.Pool | null = null;
    let fakePaymentService: FakePaymentService | null = null;
    let bookingService: BookingsService | null = null;

    afterEach(() => {
        fakePaymentService?.setTestBarrier(null);
        fakePaymentService?.setTestOutcome(null);
        bookingService?.setTestAfterTxWriteHook(null);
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

    it('reproduces deterministic overselling across 10 concurrent HTTP POST /bookings and checker reports I1 FAIL', async () => {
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

        // Seed 10 canonical seats over HTTP.
        const seedRes = await fetch(`${baseUrl}/events/seed`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                name: 'Deterministic Race Event',
                seatCount: 10,
                priceMinor: '5000',
                currency: 'USD',
            }),
        });

        expect(seedRes.status).toBe(201);
        const seeded = (await seedRes.json()) as { eventId: string; seatIds: string[] };
        const targetSeat = seeded.seatIds[0]!;
        expect(targetSeat).toBe('SEC-A-R01-S01');

        // Configure deterministic captured payment and a 10-request test barrier.
        const concurrency = 10;
        let arrived = 0;
        let markAllArrived!: () => void;
        const allArrived = new Promise<void>((resolve) => {
            markAllArrived = resolve;
        });
        let releaseBarrier!: () => void;
        const releaseGate = new Promise<void>((resolve) => {
            releaseBarrier = resolve;
        });

        paymentSvc.setTestOutcome('captured');
        paymentSvc.setTestBarrier(async () => {
            arrived += 1;
            if (arrived === concurrency) {
                markAllArrived();
            }
            await releaseGate;
        });

        // Fire 10 concurrent HTTP requests targeting the exact same seat.
        const requests = Array.from({ length: concurrency }, () =>
            fetch(`${baseUrl}/bookings`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                    eventId: seeded.eventId,
                    userId: randomUUID(),
                    seatIds: [targetSeat],
                }),
            }),
        );

        await allArrived;
        expect(arrived).toBe(concurrency);
        releaseBarrier();

        const responses = await Promise.all(requests);
        expect(responses.every((res) => res.status === 201)).toBe(true);

        const soldRes = await verifyPool.query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt FROM booking_seats WHERE event_id = $1 AND seat_id = $2 AND status = 'sold'`,
            [seeded.eventId, targetSeat],
        );
        expect(soldRes.rows[0]?.cnt).toBe(concurrency);

        // Run the standalone invariant checker directly against the Testcontainer URI.
        const checkerResults = await runInvariantChecks({
            bookingDatabaseUrl: connectionUri,
            holdGraceSeconds: 0,
            json: false,
        });

        const i1 = checkerResults.find((r) => r.id === 'I1');
        expect(i1?.status).toBe('FAIL');
        expect(i1?.violations).toHaveLength(1);
        expect(i1?.violations[0]?.metadata?.soldCount).toBe(concurrency);
    }, 120_000);
});
