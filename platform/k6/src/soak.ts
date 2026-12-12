import { check } from 'k6';
import type { Options } from 'k6/options';
import exec from 'k6/execution';
import { browseSeats, createBooking, seedEvent, uuidV4, type SeededEvent } from './lib/config.js';

const SEAT_COUNT = Number(__ENV.SOAK_SEAT_COUNT ?? 5000);
const DURATION = __ENV.SOAK_DURATION ?? '3m';
const RATE = Number(__ENV.SOAK_RATE ?? 15);

export const options: Options = {
    scenarios: {
        soak: {
            executor: 'constant-arrival-rate',
            rate: RATE,
            timeUnit: '1s',
            duration: DURATION,
            preAllocatedVUs: 30,
            maxVUs: 200,
        },
    },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export function setup(): SeededEvent {
    // Seeded exactly once: the soak run performs zero mid-run resets.
    return seedEvent({ seatCount: SEAT_COUNT });
}

/** 85% browse / 15% book, sustained for `SOAK_DURATION` (default 3m). */
export default function (data: SeededEvent): void {
    if (Math.random() < 0.15) {
        const seatId = data.seatIds[exec.scenario.iterationInTest % data.seatIds.length];
        const response = createBooking(data.eventId, uuidV4(), [seatId]);

        check(response, { 'booking request completed': (r) => r.status !== 0 });

        return;
    }

    const response = browseSeats(data.eventId);
    check(response, { 'seat list is 200': (r) => r.status === 200 });
}
