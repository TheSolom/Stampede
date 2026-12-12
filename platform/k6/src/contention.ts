import { check } from 'k6';
import type { Options } from 'k6/options';
import { createBooking, seedEvent, uuidV4, type SeededEvent } from './lib/config.js';

const VUS = Number(__ENV.CONTENTION_VUS ?? 200);

export const options: Options = {
    scenarios: {
        contention: {
            executor: 'per-vu-iterations',
            vus: VUS,
            iterations: 1,
            maxDuration: '30s',
        },
    },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export function setup(): SeededEvent {
    // A single seat is enough: every VU targets `data.seatIds[0]` exactly once.
    return seedEvent({ seatCount: 1 });
}

/**
 * Load/behavior experiment, not an assertion: every VU races for the same seat
 * with no test barrier and the confirmed/conflict/error mix is reported.
 */
export default function (data: SeededEvent): void {
    const response = createBooking(data.eventId, uuidV4(), [data.seatIds[0]]);
    check(response, { 'booking request completed': (r) => r.status !== 0 });
}
