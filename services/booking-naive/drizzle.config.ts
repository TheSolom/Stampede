import { defineConfig } from 'drizzle-kit';
import { EnvSchema } from './src/core/config/env.js';

const { BOOKING_DATABASE_URL } = EnvSchema.parse(process.env);

export default defineConfig({
    schema: './src/core/database/schema.ts',
    out: './drizzle',
    dialect: 'postgresql',
    dbCredentials: {
        url: BOOKING_DATABASE_URL,
    },
});
