import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
// The seed is read from the repository's seed/organisation.json (three levels up from docs/design/graph-prototype).
const seedFile = process.env.ATLAS_SEED ?? fileURLToPath(new URL('../../../seed/organisation.json', import.meta.url));
export default defineConfig({ plugins: [svelte()], resolve: { alias: { '@seed': seedFile } } });
