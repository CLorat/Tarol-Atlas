import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// No chunk may pass 500 kB minified (Vite's own warning size, which only warns): the build fails, so CI does. The main chunk
// went past it once unnoticed (503 kB, a whole message table pulled in by one import, catalogue D-73's note).
export const chunkBudget = 500_000;
export function budget(limit = chunkBudget): Plugin {
    return {
        name: 'chunk-budget',
        generateBundle(_, bundle) {
            for (const out of Object.values(bundle)) {
                if (out.type !== 'chunk') continue;
                const size = new TextEncoder().encode(out.code).length;
                if (size > limit) {
                    this.error(
                        `${out.fileName} is ${(size / 1000).toFixed(2)} kB, over the ${String(limit / 1000)} kB budget`,
                    );
                }
            }
        },
    };
}

// In development /api is proxied to Landscape.Host (CATALOGUE_API, default http://localhost:5080), so the app calls its
// own origin, as it will when the host serves it.
const api = process.env['CATALOGUE_API'] ?? 'http://localhost:5080';
const proxy = { '/api': api };

export default defineConfig({
    plugins: [svelte(), budget()],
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
