import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { BookingEnv } from '../config/env.js';
import * as schema from './schema.js';

@Module({
    imports: [
        DrizzleModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (config: ConfigService<BookingEnv, true>) => ({
                drizzle,
                connection: {
                    connectionString: config.get('BOOKING_DATABASE_URL', { infer: true }),
                    max: config.get('DB_POOL_MAX', { infer: true }),
                },
                schema,
            }),
        }),
    ],
})
// oxlint-disable-next-line typescript/no-extraneous-class
export class DatabaseModule {}
