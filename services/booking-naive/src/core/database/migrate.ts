import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { EnvSchema } from '../config/env.js';

/**
 * Drizzle keeps its migration journal and snapshots next to the SQL files at
 * the service root, so this path resolves the same way from `src/core/database`
 * and `dist/core/database`.
 */
export const MIGRATIONS_FOLDER = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../drizzle',
);

export async function runMigrations(connectionString: string): Promise<void> {
    const pool = new pg.Pool({ connectionString, max: 1 });
    try {
        const db = drizzle(pool);
        await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    } finally {
        await pool.end();
    }
}

const isEntrypoint =
    process.argv[1] &&
    path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
    try {
        const { BOOKING_DATABASE_URL } = EnvSchema.parse(process.env);
        await runMigrations(BOOKING_DATABASE_URL);

        console.log('Booking migrations applied.');
    } catch (error: unknown) {
        console.error('Migration failed:', error);
        process.exitCode = 1;
    }
}
