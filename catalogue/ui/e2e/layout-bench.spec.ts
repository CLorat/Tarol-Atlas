// ADR-005 §3, step M4: the map's layout time in Chromium, to set LARGE_ARROWS. Runs only when asked:
// `BENCH=1 pnpm e2e layout-bench`. The app's own graph (toElk) on the seed and on generated landscapes, laid out by
// elk.bundled in the page (Chromium's V8, the engine the app's worker runs), minimum of 5 runs after 2 warm-ups, both
// settings. The app's own worker time on the seed is read from the map page (data-layout-ms).
import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { toElk } from '../src/lib/map/elk-layout';
import type { LandscapeGraph, MapSystem } from '../src/lib/map/landscape-graph';

test.skip(!process.env['BENCH'], 'set BENCH=1 to measure the layout');

// as docs/adr/005/layout-bench.mjs: n systems, m components, about 1.6 links per component, 70 % inside the system
function generated(nsys: number, ncomp: number): LandscapeGraph {
    let x = 42;
    const rnd = (): number => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
    const systems = Array.from({ length: nsys }, (_, i) => ({ id: `s${String(i)}`, comps: [] as string[] }));
    const all: [(typeof systems)[number], string][] = [];
    for (let i = 0; i < ncomp; i++) {
        const s = systems[i % nsys]!;
        const id = `${s.id}c${String(i)}`;
        s.comps.push(id);
        all.push([s, id]);
    }
    const arrows = new Map<string, { id: string; source: string; target: string; links: [] }>();
    for (const [s, id] of all) {
        const k = 1 + Math.floor(rnd() * 2.2);
        for (let j = 0; j < k; j++) {
            const inside = rnd() < 0.7 && s.comps.length > 1;
            const target = inside
                ? s.comps[Math.floor(rnd() * s.comps.length)]!
                : all[Math.floor(rnd() * all.length)]![1];
            if (target !== id) arrows.set(`${id}>${target}`, { id: `${id}>${target}`, source: id, target, links: [] });
        }
    }
    const need = { confidentiality: 'Normal', integrity: 'Normal', availability: 'Normal' } as const;
    return {
        systems: systems.map((s): MapSystem => ({
            id: s.id,
            name: s.id,
            state: 'Live',
            ...need,
            total: s.comps.length,
            collapsed: false,
            components: s.comps.map((c) => ({ id: c, name: c, kind: 'Service', system: s.id, ...need })),
        })),
        arrows: [...arrows.values()],
    };
}

test('the layout time in Chromium', async ({ page }) => {
    test.setTimeout(600_000);
    await page.goto('/#/map');
    await expect(page.locator('[data-layout-ms]')).toBeVisible();
    const worker = await page.locator('[data-layout-ms]').getAttribute('data-layout-ms');
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve('elkjs/lib/elk.bundled.js') });
    const rows: string[] = [`seed, app's worker (first layout, a cold worker): ${String(worker)} ms`];
    for (const [nsys, ncomp] of [
        [8, 30],
        [20, 100],
        [30, 200],
        [40, 300],
    ] as const) {
        const graph = generated(nsys, ncomp);
        for (const fast of [false, true]) {
            const elk = toElk(graph);
            const options = fast
                ? {
                      ...elk.layoutOptions,
                      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
                      'elk.layered.considerModelOrder.strategy': 'NONE',
                      'elk.layered.cycleBreaking.strategy': 'GREEDY',
                      'elk.layered.thoroughness': '1',
                  }
                : {
                      ...elk.layoutOptions,
                      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
                      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
                  };
            const ms = await page.evaluate(
                async (g) => {
                    const ELK = (globalThis as unknown as { ELK: new () => { layout(g: unknown): Promise<unknown> } })
                        .ELK;
                    const e = new ELK();
                    for (let i = 0; i < 2; i++) await e.layout(structuredClone(g));
                    let best = Infinity;
                    for (let i = 0; i < 5; i++) {
                        const t = performance.now();
                        await e.layout(structuredClone(g));
                        best = Math.min(best, performance.now() - t);
                    }
                    return best;
                },
                { ...elk, layoutOptions: options },
            );
            rows.push(
                `${String(ncomp)} components, ${String(graph.arrows.length)} arrows, ${fast ? 'fast' : 'network simplex'}: ${ms.toFixed(1)} ms`,
            );
        }
    }
    // written next to the ADR, so the numbers it quotes are the ones measured
    await writeFile(
        join(import.meta.dirname, '..', '..', '..', 'docs', 'adr', '005', 'layout-chromium.txt'),
        `${rows.join('\n')}\n`,
    );
});
