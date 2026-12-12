/**
 * Minimal ambient declarations for the modules k6 injects at runtime.
 * Keep this file intentionally small: only the APIs used by the scenarios.
 */

// k6 exposes this global with a leading underscore; the name is not ours to change.
// oxlint-disable-next-line no-underscore-dangle
declare const __ENV: Record<string, string | undefined>;

declare const console: {
    log(...values: unknown[]): void;
    warn(...values: unknown[]): void;
    error(...values: unknown[]): void;
};

declare module 'k6' {
    import type { Response } from 'k6/http';

    export function check<T>(
        value: T,
        sets: Record<string, (value: T) => boolean>,
        tags?: Record<string, string>,
    ): boolean;

    export function sleep(seconds: number): void;

    export type { Response };
}

declare module 'k6/http' {
    export interface Response {
        status: number;
        body: string;
        headers: Record<string, string>;
        json<T = unknown>(): T;
    }

    export interface RequestParams {
        headers?: Record<string, string>;
        tags?: Record<string, string>;
        timeout?: string;
    }

    const http: {
        get(url: string, params?: RequestParams): Response;
        post(url: string, body?: string | null, params?: RequestParams): Response;
    };

    export default http;
}

declare module 'k6/metrics' {
    export class Counter {
        constructor(name: string, isTime?: boolean);
        add(value: number, tags?: Record<string, string>): void;
    }
}

declare module 'k6/execution' {
    const execution: {
        scenario: {
            name: string;
            iterationInTest: number;
        };
    };

    export default execution;
}

declare module 'k6/options' {
    export interface Options {
        scenarios?: Record<string, unknown>;
        thresholds?: Record<string, string[]>;
        summaryTrendStats?: string[];
    }
}
