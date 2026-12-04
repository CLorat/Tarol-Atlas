import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// The production build goes into the server's wwwroot: one process serves the app and the API (ADR-002).
// In development, /api is proxied to the server (ATLAS_API, default http://localhost:5080), so the app always calls its own
// origin, as in production.
const api = process.env['ATLAS_API'] ?? 'http://localhost:5080';

export default defineConfig({
    plugins: [svelte()],
    base: './',
    build: {
        target: 'es2022',
        outDir: '../src/Tarol.Atlas.Server/wwwroot',
        emptyOutDir: true,
        chunkSizeWarningLimit: 2000,
    },
    server: { port: 5173, strictPort: true, proxy: { '/api': api, '/health': api } },
    preview: { port: 5173, strictPort: true, proxy: { '/api': api, '/health': api } },
    test: { include: ['src/**/*.test.ts'] },
});
