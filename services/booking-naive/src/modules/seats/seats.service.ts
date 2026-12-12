import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { events, seats } from '../../core/database/schema.js';
import * as schema from '../../core/database/schema.js';
import type { ListSeatsResponseDto } from './seats.dto.js';
import { SeatStatus } from './seat-status.js';

@Injectable()
export class SeatsService {
    constructor(@InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>) {}

    async listSeats(eventId: string, statusFilter?: SeatStatus): Promise<ListSeatsResponseDto> {
        const allRows = await this.db.select().from(seats).where(eq(seats.eventId, eventId));

        if (allRows.length === 0) {
            const existingEvent = await this.db
                .select({ id: events.id })
                .from(events)
                .where(eq(events.id, eventId));

            if (existingEvent.length === 0) {
                throw new NotFoundException(`Event ${eventId} not found`);
            }
        }

        const available = allRows.filter((s) => s.status === SeatStatus.Available).length;
        const sold = allRows.filter((s) => s.status === SeatStatus.Sold).length;
        const filtered = statusFilter ? allRows.filter((s) => s.status === statusFilter) : allRows;

        return {
            eventId,
            total: allRows.length,
            available,
            sold,
            seats: filtered.map((s) => ({
                seatId: s.seatId,
                section: s.section,
                rowLabel: s.rowLabel,
                seatNumber: s.seatNumber,
                priceMinor: s.priceMinor.toString(),
                currency: s.currency,
                status: s.status,
            })),
        };
    }
}
