import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { createTestConfig } from '../../test/config.js';
import { SeedGuard } from './seed.guard.js';

describe('SeedGuard (fail closed)', () => {
    const dummyContext = {} as never;

    it('allows seeding in development when ENABLE_DEV_SEED is true', () => {
        const guard = new SeedGuard(
            createTestConfig({ NODE_ENV: 'development', ENABLE_DEV_SEED: 'true' }),
        );
        expect(guard.canActivate(dummyContext)).toBe(true);
    });

    it('forbids seeding in development when ENABLE_DEV_SEED is false', () => {
        const guard = new SeedGuard(
            createTestConfig({ NODE_ENV: 'development', ENABLE_DEV_SEED: 'false' }),
        );
        expect(() => guard.canActivate(dummyContext)).toThrow(ForbiddenException);
    });

    it('forbids seeding when ENABLE_DEV_SEED is not configured', () => {
        const guard = new SeedGuard(
            createTestConfig({ NODE_ENV: 'development', ENABLE_DEV_SEED: undefined }),
        );
        expect(() => guard.canActivate(dummyContext)).toThrow(ForbiddenException);
    });

    it('forbids seeding in production even when ENABLE_DEV_SEED is true', () => {
        const guard = new SeedGuard(
            createTestConfig({ NODE_ENV: 'production', ENABLE_DEV_SEED: 'true' }),
        );
        expect(() => guard.canActivate(dummyContext)).toThrow(ForbiddenException);
    });
});
