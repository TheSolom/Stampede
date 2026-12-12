import { ConfigModule } from '@nestjs/config';
import { BOOKING_ENV_FILE, EnvSchema } from './env.js';

/** Loads and validates `services/booking-naive/.env` through Nest's ConfigModule. */
export function bookingConfigModule() {
    return ConfigModule.forRoot({
        isGlobal: true,
        envFilePath: BOOKING_ENV_FILE,
        validationSchema: EnvSchema,
    });
}
