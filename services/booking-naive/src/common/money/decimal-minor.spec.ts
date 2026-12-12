import { describe, expect, it, vi } from 'vitest';
import { DecimalMinorStringSchema, PG_BIGINT_MAX } from './decimal-minor.js';

describe('DecimalMinorStringSchema', () => {
    it('accepts valid canonical BIGINT decimal strings', () => {
        expect(DecimalMinorStringSchema.parse('0')).toBe('0');
        expect(DecimalMinorStringSchema.parse('5000')).toBe('5000');
        expect(DecimalMinorStringSchema.parse('9223372036854775807')).toBe(
            PG_BIGINT_MAX.toString(),
        );
    });

    it('rejects out-of-range, non-canonical, numeric, negative, decimal, empty, and huge strings', () => {
        const invalidInputs: unknown[] = [
            '9223372036854775808',
            '00',
            '01',
            5000,
            '-1',
            '50.00',
            '',
            '9'.repeat(1000),
        ];

        for (const input of invalidInputs) {
            expect(DecimalMinorStringSchema.safeParse(input).success).toBe(false);
        }
    });

    it('never invokes BigInt() when max(19) or canonical regex fails', () => {
        const bigIntSpy = vi.spyOn(globalThis, 'BigInt');
        try {
            expect(DecimalMinorStringSchema.safeParse('9'.repeat(100)).success).toBe(false);
            expect(DecimalMinorStringSchema.safeParse('00').success).toBe(false);
            expect(DecimalMinorStringSchema.safeParse('50.00').success).toBe(false);
            expect(bigIntSpy).not.toHaveBeenCalled();
        } finally {
            bigIntSpy.mockRestore();
        }
    });
});
