import fs from 'node:fs';
import path from 'node:path';

const MAX_FILE_BYTES = 500 * 1024;

function checkLargeFiles(files) {
    let failed = false;
    for (const file of files) {
        if (!fs.existsSync(file)) continue;
        const { size } = fs.statSync(file);
        if (size > MAX_FILE_BYTES) {
            console.error(
                `[check-added-large-files] ${file} is ${(size / 1024).toFixed(1)} KB (limit: ${MAX_FILE_BYTES / 1024} KB)`,
            );
            failed = true;
        }
    }
    if (failed) process.exit(1);
}

function generateEnvExample() {
    const envPath = path.resolve('.env');
    const examplePath = path.resolve('.env.example');
    if (!fs.existsSync(envPath)) return;

    const envLines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    const existingKeys = new Set();
    const exampleLines = fs.existsSync(examplePath)
        ? fs.readFileSync(examplePath, 'utf8').split(/\r?\n/)
        : ['# Copy to .env (never commit .env). Dev-only values.'];

    for (const line of exampleLines) {
        const match = line.match(/^([A-Za-z_]\w*)=/);
        if (match) existingKeys.add(match[1]);
    }

    const additions = [];
    for (const line of envLines) {
        const match = line.match(/^([A-Za-z_]\w*)=/);
        if (match && !existingKeys.has(match[1])) {
            existingKeys.add(match[1]);
            additions.push(`${match[1]}=`);
        }
    }

    if (additions.length === 0) return;

    const trimmed = exampleLines.at(-1) === '' ? exampleLines.slice(0, -1) : exampleLines;
    const next = [...trimmed, ...additions, ''].join('\n');
    fs.writeFileSync(examplePath, next, 'utf8');
    console.log(`[env-example] Added ${additions.length} key(s) to .env.example`);
}

const [command, ...files] = process.argv.slice(2);

switch (command) {
    case 'large-files':
        checkLargeFiles(files);
        break;
    case 'env-example':
        generateEnvExample();
        break;
    default:
        console.error(`Unknown hook command: ${command ?? '(none)'}`);
        process.exit(1);
}
