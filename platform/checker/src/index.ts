import { loadConfig } from './config.js';
import { formatReport, hasFailures } from './invariants.js';
import { runInvariantChecks } from './runner.js';

async function main(): Promise<void> {
    const config = loadConfig();
    const results = await runInvariantChecks(config);

    console.log(formatReport(results, config.json));

    if (hasFailures(results)) {
        process.exitCode = 1;
    }
}

try {
    await main();
} catch (error: unknown) {
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    console.error(`Checker execution failed: ${message}`);
    process.exitCode = 1;
}
