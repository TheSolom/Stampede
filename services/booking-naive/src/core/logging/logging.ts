export type LogLevel = 'info' | 'warn' | 'error';

export interface LogFields {
    requestId?: string;
    bookingId?: string;
    paymentId?: string;
    [key: string]: unknown;
}

export type LogSink = (line: string) => void;

function defaultLogSink(line: string): void {
    const { level } = JSON.parse(line) as { level: LogLevel };

    if (level === 'error') {
        console.error(line);
    } else if (level === 'warn') {
        console.warn(line);
    } else {
        console.log(line);
    }
}

let activeLogSink: LogSink = defaultLogSink;

/** Replaces the log sink in tests to assert structured JSON log output. */
export function setLogSink(sink: LogSink | null): void {
    activeLogSink = sink ?? defaultLogSink;
}

/** Emits a single-line structured JSON log record. */
export function logEvent(level: LogLevel, event: string, fields: LogFields = {}): void {
    const payload = {
        timestamp: new Date().toISOString(),
        level,
        service: 'booking',
        event,
        ...fields,
    };
    activeLogSink(JSON.stringify(payload));
}
