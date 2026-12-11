import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// In development /api is proxied to Landscape.Host (CATALOGUE_API, default http://localhost:5080), so the app calls its
// own origin, as it will when the host serves it.
const api = process.env['CATALOGUE_API'] ?? 'http://localhost:5080';
const proxy = { '/api': api };

export default defineConfig({
    plugins: [svelte()],
    base: './',
    build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
    server: { port: 5174, strictPort: true, proxy },
    preview: { port: 5174, strictPort: true, proxy },
    test: { include: ['src/**/*.test.ts'] },
});
