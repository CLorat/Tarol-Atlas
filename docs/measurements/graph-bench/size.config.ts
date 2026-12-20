import { defineConfig } from 'vite'; import { svelte } from '@sveltejs/vite-plugin-svelte';
const e = process.env.ENTRY!;
export default defineConfig({ plugins: [svelte()], build: { outDir: `dist-size/${e}`, emptyOutDir: true, codeSplitting: false, rollupOptions: { input: `size/${e}.ts` } } } as any);
