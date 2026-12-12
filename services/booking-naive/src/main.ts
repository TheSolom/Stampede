import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureBookingApp } from './core/app.setup.js';
import { bookingConfigModule } from './core/config/config.module.js';
import type { BookingEnv } from './core/config/env.js';
import { logEvent } from './core/logging/logging.js';
import { shutdownTelemetry, startTelemetry } from './core/telemetry/telemetry.js';

export type { RequestWithId } from './common/interfaces/request-with-id.js';

@Module({
    imports: [bookingConfigModule(), AppModule],
})
// oxlint-disable-next-line typescript/no-extraneous-class
class RootModule {}

async function bootstrap(): Promise<void> {
    const app = await NestFactory.create(RootModule, { logger: false, abortOnError: false });
    const config = app.get(ConfigService) as ConfigService<BookingEnv, true>;

    startTelemetry({
        serviceName: config.get('OTEL_SERVICE_NAME', { infer: true }),
        endpoint: config.get('OTEL_EXPORTER_OTLP_ENDPOINT', { infer: true }),
    });

    configureBookingApp(app);

    const port = config.get('BOOKING_PORT', { infer: true });
    await app.listen(port);
    logEvent('info', 'service.started', { port });

    const shutdown = async () => {
        await app.close();
        await shutdownTelemetry();
    };
    process.once('SIGTERM', () => void shutdown());
    process.once('SIGINT', () => void shutdown());
}

try {
    await bootstrap();
} catch (error: unknown) {
    logEvent('error', 'service.boot_failed', {
        error: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
}
