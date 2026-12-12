import { check } from 'k6';
import type { Options } from 'k6/options';
import exec from 'k6/execution';
import { browseSeats, createBooking, seedEvent, uuidV4, type SeededEvent } from './lib/config.js';

const SEAT_COUNT = Number(__ENV.SEAT_COUNT ?? 10_000);
const PEAK_RATE = Number(__ENV.SPIKE_PEAK_RATE ?? 150);
const PEAK_VUS = Number(__ENV.PEAK_VUS ?? 300);

export const options: Options = {
    scenarios: {
        spike: {
            executor: 'ramping-arrival-rate',
            startRate: 10,
            timeUnit: '1s',
            preAllocatedVUs: 50,
            maxVUs: PEAK_VUS,
            stages: [
                { target: PEAK_RATE, duration: '5s' },
                { target: PEAK_RATE, duration: '30s' },
                { target: 0, duration: '10s' },
            ],
        },
    },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export function setup(): SeededEvent {
    // 10,000 seats comfortably exceed the ~5,650 scheduled iterations so seat
    // exhaustion never contaminates the concurrency/latency measurements.
    return seedEvent({ seatCount: SEAT_COUNT });
}

/** One browse plus one deterministic per-iteration booking attempt. */
export default function (data: SeededEvent): void {
    const iteration = exec.scenario.iterationInTest;

    const listResponse = browseSeats(data.eventId);
    check(listResponse, { 'seat list is 200': (r) => r.status === 200 });

    const seatId = data.seatIds[iteration % data.seatIds.length];
    const bookingResponse = createBooking(data.eventId, uuidV4(), [seatId]);
    check(bookingResponse, { 'booking request completed': (r) => r.status !== 0 });
}
