import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// In development /api is proxied to Landscape.Host (CATALOGUE_API, default http://localhost:5080), so the app calls its
// own origin, as it will when the host serves it.
const api = process.env['CATALOGUE_API'] ?? 'http://localhost:5080';
const proxy = { '/api': api };

export default defineConfig({
    plugins: [svelte()],
    base: './',
    build: {
        target: 'es2022',
        outDir: 'dist',
        emptyOutDir: true,
        // the framework (Svelte, Tarol-Svelte, tarol-components, tarol-design) in a chunk of its own: it changes with a
        // Tarol release, the app with every feature, so the browser keeps it cached, and neither nears Vite's 500 kB warning
        rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'framework', test: /node_modules/ }] } } },
    },
    server: { port: 5174, strictPort: true, proxy },
    preview: { port: 5174, strictPort: true, proxy },
    test: { include: ['src/**/*.test.ts'] },
});
