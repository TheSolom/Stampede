import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../core/database/schema.js';

@Controller('health')
export class HealthController {
    constructor(@InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>) {}

    @Get()
    liveness(): { status: string; service: string } {
        return { status: 'ok', service: 'booking' };
    }

    @Get('ready')
    async readiness(): Promise<{ status: string; service: string }> {
        try {
            await this.db.execute(sql`SELECT 1`);
            return { status: 'ready', service: 'booking' };
        } catch (error) {
            throw new ServiceUnavailableException({
                status: 'unavailable',
                service: 'booking',
                error: error instanceof Error ? error.message : 'Database unreachable',
            });
        }
    }
}
