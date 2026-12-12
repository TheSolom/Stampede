import { NodeSDK } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';

let sdk: NodeSDK | null = null;

export interface TelemetrySettings {
    serviceName: string;
    /** When unset, telemetry export stays disabled. */
    endpoint?: string;
}

/** Initializes OpenTelemetry when an OTLP endpoint is configured. */
export function startTelemetry({ serviceName, endpoint }: TelemetrySettings): void {
    if (!endpoint || sdk) {
        return;
    }

    const normalized = endpoint.replace(/\/$/, '');
    sdk = new NodeSDK({
        serviceName,
        traceExporter: new OTLPTraceExporter({ url: `${normalized}/v1/traces` }),
        instrumentations: [getNodeAutoInstrumentations()],
    });
    sdk.start();
}

export async function shutdownTelemetry(): Promise<void> {
    if (sdk) {
        await sdk.shutdown();
        sdk = null;
    }
}
