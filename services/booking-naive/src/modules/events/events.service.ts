import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { logEvent } from '../../core/logging/logging.js';
import { events, seats } from '../../core/database/schema.js';
import * as schema from '../../core/database/schema.js';
import { SeatStatus } from '../seats/seat-status.js';
import { formatCanonicalSeat } from './canonical-seat.js';
import type { SeedEventInput, SeedEventResponseDto } from './events.dto.js';

const SEED_INSERT_BATCH_SIZE = 1000;

@Injectable()
export class EventsService {
    constructor(@InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>) {}

    async seedEvent(dto: SeedEventInput, requestId: string): Promise<SeedEventResponseDto> {
        const eventId = dto.eventId ?? randomUUID();
        const priceMinor = BigInt(dto.priceMinor);
        const seatIds: string[] = [];

        const seatRows = Array.from({ length: dto.seatCount }, (_, idx) => {
            const seat = formatCanonicalSeat(idx);
            seatIds.push(seat.seatId);

            return {
                eventId,
                seatId: seat.seatId,
                section: seat.section,
                rowLabel: seat.rowLabel,
                seatNumber: seat.seatNumber,
                priceMinor,
                currency: dto.currency,
                status: SeatStatus.Available,
            };
        });

        await this.db.transaction(async (tx) => {
            await tx.insert(events).values({
                id: eventId,
                name: dto.name,
                totalSeats: dto.seatCount,
            });

            for (let i = 0; i < seatRows.length; i += SEED_INSERT_BATCH_SIZE) {
                await tx.insert(seats).values(seatRows.slice(i, i + SEED_INSERT_BATCH_SIZE));
            }
        });

        logEvent('info', 'event.seeded', {
            requestId,
            eventId,
            totalSeats: dto.seatCount,
            priceMinor: dto.priceMinor,
        });

        return {
            eventId,
            name: dto.name,
            totalSeats: dto.seatCount,
            priceMinor: dto.priceMinor,
            currency: dto.currency,
            seatIds,
        };
    }
}
