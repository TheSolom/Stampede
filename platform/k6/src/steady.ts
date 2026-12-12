import { check } from 'k6';
import type { Options } from 'k6/options';
import exec from 'k6/execution';
import { browseSeats, createBooking, seedEvent, uuidV4, type SeededEvent } from './lib/config.js';

const SEAT_COUNT = Number(__ENV.SEAT_COUNT ?? 300);

export const options: Options = {
    scenarios: {
        steady: {
            executor: 'constant-arrival-rate',
            rate: 10,
            timeUnit: '1s',
            duration: '60s',
            preAllocatedVUs: 20,
            maxVUs: 100,
        },
    },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export function setup(): SeededEvent {
    return seedEvent({ seatCount: SEAT_COUNT });
}

/** 80% browse / 20% book at a steady 10 iterations/s. */
export default function (data: SeededEvent): void {
    if (Math.random() < 0.2) {
        const seatId = data.seatIds[exec.scenario.iterationInTest % data.seatIds.length];
        const response = createBooking(data.eventId, uuidV4(), [seatId]);

        check(response, { 'booking request completed': (r) => r.status !== 0 });

        return;
    }

    const response = browseSeats(data.eventId);
    check(response, { 'seat list is 200': (r) => r.status === 200 });
}
