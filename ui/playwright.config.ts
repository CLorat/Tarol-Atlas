import { defineConfig, devices } from '@playwright/test';

// End-to-end tests on the real server (e2e/serve.mjs: Tarol.Atlas.Server on a copy of the example) and the built app
// (`vite preview`, which proxies /api to the server). PW_CHROMIUM points at a preinstalled Chromium where the browsers of
// this Playwright version are not installed.
const executablePath = process.env['PW_CHROMIUM'];

export default defineConfig({
    testDir: 'e2e',
    fullyParallel: false,
    workers: 1,
    forbidOnly: !!process.env['CI'],
    retries: process.env['CI'] ? 1 : 0,
    timeout: 60_000,
    reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: 'http://localhost:5173',
        ...devices['Desktop Chrome'],
        viewport: { width: 1500, height: 900 },
        launchOptions: executablePath ? { executablePath } : {},
        trace: 'off',
    },
    webServer: [
        {
            command: 'node e2e/serve.mjs',
            url: 'http://localhost:5080/health/ready',
            timeout: 240_000,
            reuseExistingServer: false,
            stdout: 'ignore',
            stderr: 'pipe',
        },
        {
            command: 'pnpm build && pnpm preview',
            url: 'http://localhost:5173',
            timeout: 120_000,
            reuseExistingServer: false,
        },
    ],
});
