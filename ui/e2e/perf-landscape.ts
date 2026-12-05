// A synthetic landscape for the performance target (phase 6): 500 elements, 2000 connections. Deterministic.
// 4 sites with 5 zones each; per zone hosts that run services and databases; 60 % of the connections stay inside a zone,
// the rest cross zones, allowed by one firewall rule per pair of sites, as in a real landscape.
// By hand: `node e2e/perf-landscape.ts <folder> [elements] [connections]` (Node ≥ 22.18 runs TypeScript).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** A small seeded generator (mulberry32), so the landscape is the same on every machine. */
function random(seed: number): () => number {
    let a = seed;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function perfLandscape(elements = 500, connections = 2000): string {
    const rnd = random(42);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
    const sites = 4;
    const zones = Array.from({ length: sites * 5 }, (_, i) => ({
        site: `s${Math.floor(i / 5)}`,
        id: `s${Math.floor(i / 5)}z${i % 5}`,
    }));
    const perZone = Math.floor(elements / zones.length);
    const out = [
        `title "Performance: ${elements} elements, ${connections} connections"`,
        'diagram { direction right; detail simple }',
        '',
    ];
    for (let s = 0; s < sites; s++) out.push(`zone s${s} "Site ${s}" { trust high }`);
    for (const z of zones) out.push(`zone ${z.id} "Zone ${z.id}" { parent ${z.site}; trust medium }`);
    for (let a = 0; a < sites; a++)
        for (let b = 0; b < sites; b++) out.push(`rule r-${a}-${b} { device fw; from s${a}; to s${b}; ports 8080 }`);

    const apps: { id: string; zone: string }[] = [];
    const hosts: { id: string; zone: string; apps: string[] }[] = [];
    for (const z of zones) {
        let n = 0;
        for (let h = 0; n < perZone; h++) {
            const host = { id: `${z.id}-h${h}`, zone: z.id, apps: [] as string[] };
            n++;
            for (let c = 0; c < 4 && n < perZone; c++, n++) {
                const id = `${host.id}-a${c}`;
                host.apps.push(id);
                apps.push({ id, zone: z.id });
            }
            hosts.push(host);
        }
    }
    const edges = new Map<string, string[]>(apps.map((a) => [a.id, []]));
    const seen = new Set<string>();
    while (seen.size < connections) {
        const src = pick(apps);
        const pool = rnd() < 0.6 ? apps.filter((a) => a.zone === src.zone) : apps;
        const dst = pick(pool).id;
        if (dst === src.id || seen.has(`${src.id} ${dst}`)) continue;
        seen.add(`${src.id} ${dst}`);
        edges.get(src.id)!.push(`-> ${dst}:http { type sync }`);
    }
    for (const h of hosts) {
        out.push('', `element ${h.id} "Host ${h.id}" {`, '  kind host', `  zone ${h.zone}`);
        h.apps.forEach((id, c) => {
            out.push(`  element ${id} "App ${id}" {`, `    kind ${c === 3 ? 'database' : 'service'}`);
            out.push('    interface http { port 8080; app http; exposure internal }');
            for (const e of edges.get(id)!) out.push(`    ${e}`);
            out.push('  }');
        });
        out.push('}');
    }
    return `${out.join('\n')}\n`;
}

if (import.meta.filename === process.argv[1]) {
    const folder = process.argv[2] ?? '.';
    mkdirSync(folder, { recursive: true });
    writeFileSync(
        join(folder, 'perf.atlas'),
        perfLandscape(Number(process.argv[3] ?? 500), Number(process.argv[4] ?? 2000)),
    );
}
