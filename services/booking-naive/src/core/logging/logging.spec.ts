import { afterEach, describe, expect, it, vi } from 'vitest';
import { logEvent, setLogSink } from './logging.js';

describe('default log sink', () => {
    afterEach(() => {
        setLogSink(null);
        vi.restoreAllMocks();
    });

    it('routes errors and warnings to their matching console methods', () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        logEvent('info', 'booking-created');
        logEvent('warn', 'payment-retry');
        logEvent('error', 'payment-failed');

        expect(log).toHaveBeenCalledWith(expect.stringContaining('"level":"info"'));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"level":"warn"'));
        expect(error).toHaveBeenCalledWith(expect.stringContaining('"level":"error"'));
    });
});
