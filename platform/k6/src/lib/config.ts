import http, { type Response } from 'k6/http';
import { Counter } from 'k6/metrics';

/** Booking service base URL; override with `-e BASE_URL=http://host:port`. */
let baseUrl = __ENV.BASE_URL ?? 'http://localhost:3002';
while (baseUrl.endsWith('/')) {
    baseUrl = baseUrl.slice(0, -1);
}
export const BASE_URL = baseUrl;

const NO_STATUS = new Counter('http_no_status');

const STATUS_COUNTERS: Record<string, Counter> = {
    '201': new Counter('http_201'),
    '402': new Counter('http_402'),
    '404': new Counter('http_404'),
    '409': new Counter('http_409'),
    '422': new Counter('http_422'),
    '500': new Counter('http_500'),
};

const TIMEOUT_COUNTER = new Counter('http_timeout');

/**
 * Records one explicit HTTP status counter per request. A status of `0` means
 * k6 could not complete the request (connection refused, timeout, ...).
 */
export function recordHttpStatus(status: number): void {
    if (status === 0) {
        TIMEOUT_COUNTER.add(1);
        return;
    }
    const counter = STATUS_COUNTERS[String(status)];
    if (counter) {
        counter.add(1);
    } else {
        NO_STATUS.add(1);
    }
}

/** RFC 4122 v4 UUID generated inside the k6 runtime (no Node built-ins). */
export function uuidV4(): string {
    const hex = '0123456789abcdef';
    let value = '';
    for (let index = 0; index < 36; index += 1) {
        if (index === 8 || index === 13 || index === 18 || index === 23) {
            value += '-';
        } else if (index === 14) {
            value += '4';
        } else if (index === 19) {
            value += hex[8 + Math.floor(Math.random() * 4)];
        } else {
            value += hex[Math.floor(Math.random() * 16)];
        }
    }
    return value;
}

export interface SeededEvent {
    eventId: string;
    name: string;
    totalSeats: number;
    priceMinor: string;
    currency: string;
    seatIds: string[];
}

export interface SeedEventParams {
    seatCount: number;
    /** Canonical non-negative decimal integer string, e.g. `"5000"`. */
    priceMinor?: string;
    name?: string;
}

function jsonHeaders(name: string): {
    headers: Record<string, string>;
    tags: Record<string, string>;
} {
    return {
        headers: { 'content-type': 'application/json' },
        tags: { name },
    };
}

/** Seeds one event through the dev-only `POST /events/seed` endpoint. */
export function seedEvent({ seatCount, priceMinor = '5000', name }: SeedEventParams): SeededEvent {
    const response = http.post(
        `${BASE_URL}/events/seed`,
        JSON.stringify({ seatCount, priceMinor, name }),
        jsonHeaders('POST /events/seed'),
    );
    recordHttpStatus(response.status);

    if (response.status !== 201) {
        throw new Error(`Event seed failed: HTTP ${response.status} ${response.body}`);
    }

    return response.json<SeededEvent>();
}

export function browseSeats(eventId: string): Response {
    const response = http.get(`${BASE_URL}/events/${eventId}/seats`, {
        tags: { name: 'GET /events/:eventId/seats' },
    });
    recordHttpStatus(response.status);
    return response;
}

export function createBooking(eventId: string, userId: string, seatIds: string[]): Response {
    const response = http.post(
        `${BASE_URL}/bookings`,
        JSON.stringify({ eventId, userId, seatIds }),
        jsonHeaders('POST /bookings'),
    );
    recordHttpStatus(response.status);
    return response;
}
