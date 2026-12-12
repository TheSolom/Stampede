import { CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BookingEnv } from '../../core/config/env.js';

/** Fail-closed guard protecting development/test-only seed endpoints. */
@Injectable()
export class SeedGuard implements CanActivate {
    constructor(private readonly config: ConfigService<BookingEnv, true>) {}

    canActivate(_context: ExecutionContext): boolean {
        const isProd = this.config.get('NODE_ENV', { infer: true }) === 'production';
        const isSeedEnabled = this.config.get('ENABLE_DEV_SEED', { infer: true }) === 'true';

        if (isProd || !isSeedEnabled) {
            throw new ForbiddenException(
                'Seeding is disabled outside non-production environments with ENABLE_DEV_SEED=true',
            );
        }

        return true;
    }
}
