// Starts Tarol.Atlas.Server for the end-to-end tests on a fresh, writable copy of the example landscape
// (ui/.e2e/landscape), so a test can change a file and watch the app reload. ATLAS_E2E_PORT sets the port (5080).
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ui = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(ui, '..');
const landscape = join(ui, '.e2e', 'landscape');
rmSync(join(ui, '.e2e'), { recursive: true, force: true });
mkdirSync(landscape, { recursive: true });
cpSync(join(repo, 'examples', 'webshop-fra1'), landscape, { recursive: true });

const port = process.env['ATLAS_E2E_PORT'] ?? '5080';
const server = spawn(
    'dotnet',
    ['run', '--project', join(repo, 'src', 'Tarol.Atlas.Server'), '-c', 'Release', '--no-launch-profile'],
    {
        stdio: 'inherit',
        env: {
            ...process.env,
            ASPNETCORE_URLS: `http://localhost:${port}`,
            Atlas__Source__Path: landscape,
            Atlas__DataDirectory: join(ui, '.e2e', 'data'),
            // the tests change files and expect the change quickly
            Atlas__Source__Debounce: '00:00:00.200',
        },
    },
);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('error', (error) => {
    process.stderr.write(`could not start the server with dotnet (is the .NET SDK on PATH?): ${error.message}\n`);
    process.exit(1);
});
server.on('exit', (code) => process.exit(code ?? 0));
