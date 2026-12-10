import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// In development /api and /tarol are proxied to Landscape.Host (CATALOGUE_API, default http://localhost:5080), so the app calls its
// own origin, as it will when the host serves it.
const api = process.env['CATALOGUE_API'] ?? 'http://localhost:5080';
// The message hub (findings changed) is a WebSocket below /tarol.
const proxy = { '/api': api, '/tarol': { target: api, ws: true } };

export default defineConfig({
    plugins: [svelte()],
    base: './',
    build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
    server: { port: 5174, strictPort: true, proxy },
    preview: { port: 5174, strictPort: true, proxy },
    test: { include: ['src/**/*.test.ts'] },
});
