#!/usr/bin/env node
/**
 * Local-only benchmark reset: truncates the Phase 1 booking tables.
 *
 * Never exposed as an HTTP endpoint. Refuses to run against production or a
 * non-local host unless ALLOW_DB_RESET=1 is set explicitly.
 */
import process from 'node:process';
import pg from 'pg';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const databaseUrl = process.env.BOOKING_DATABASE_URL;
const allowUnsafeReset = process.env.ALLOW_DB_RESET === '1';

if (!databaseUrl) {
    console.error(
        'BOOKING_DATABASE_URL is required. Copy services/booking-naive/.env.example to services/booking-naive/.env.',
    );
    process.exit(1);
}

let parsedUrl;
try {
    parsedUrl = new URL(databaseUrl);
} catch {
    console.error('BOOKING_DATABASE_URL is not a valid URL.');
    process.exit(1);
}

if (!['postgres:', 'postgresql:'].includes(parsedUrl.protocol)) {
    console.error(`Unsupported database protocol: ${parsedUrl.protocol}`);
    process.exit(1);
}

if (
    !allowUnsafeReset &&
    (process.env.NODE_ENV === 'production' || !LOCAL_HOSTS.has(parsedUrl.hostname))
) {
    console.error(
        `Refusing to reset ${parsedUrl.hostname}/${parsedUrl.pathname.slice(1)}. ` +
            'Set ALLOW_DB_RESET=1 to override (never run this against production).',
    );
    process.exit(1);
}

const client = new pg.Client({ connectionString: databaseUrl });

try {
    await client.connect();
    await client.query('TRUNCATE TABLE booking_seats, payments, bookings, seats, events CASCADE;');
    console.log(`Truncated booking tables in ${parsedUrl.hostname}/${parsedUrl.pathname.slice(1)}`);
} catch (error) {
    console.error(`Reset failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
} finally {
    await client.end();
}
