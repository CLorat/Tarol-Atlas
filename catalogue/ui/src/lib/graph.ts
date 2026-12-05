// The system map: systems as nodes, an edge where an active component of one system needs an active component of another,
// laid out in layers (who needs comes left of what it needs). Pure and deterministic: the same snapshot gives the same
// picture. A graph component in Tarol-Svelte would take this over (request tarol-svelte-02-graph.md).
import type { LinkKind, SoftwareSystemState } from './api';
import type { Snapshot } from './landscape';

export interface MapNode {
    readonly id: string;
    readonly name: string;
    readonly state: SoftwareSystemState;
    /** Active components. */
    readonly components: number;
    readonly layer: number;
    /** Position in its layer, from the top. */
    readonly row: number;
}

export interface MapEdge {
    readonly source: string;
    readonly target: string;
    /** The component links it stands for: `source component -> target component (kind)`. */
    readonly links: readonly { readonly source: string; readonly target: string; readonly kind: LinkKind }[];
}

export interface SystemMap {
    readonly nodes: readonly MapNode[];
    readonly edges: readonly MapEdge[];
    readonly layers: number;
    /** The most nodes in one layer. */
    readonly rows: number;
}

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');

/** The map of the landscape's systems. */
export function systemMap(s: Snapshot): SystemMap {
    const components = new Map(s.components.map((c) => [c.id, c]));
    const names = new Map(s.systems.map((x) => [x.id, x.name]));
    const edges = new Map<string, MapEdge & { links: MapEdge['links'][number][] }>();
    for (const l of s.links) {
        const source = components.get(l.source);
        const target = components.get(l.target);
        if (l.state !== 'Active' || source?.state !== 'Active' || target?.state !== 'Active') continue;
        if (source.system === target.system) continue;
        const key = `${source.system}>${target.system}`;
        const edge = edges.get(key) ?? { source: source.system, target: target.system, links: [] };
        edge.links.push({ source: source.name, target: target.name, kind: l.kind });
        edges.set(key, edge);
    }
    const ordered = [...s.systems].sort((a, b) => byText(a.name, b.name));
    const out = new Map<string, string[]>(ordered.map((x) => [x.id, []]));
    for (const e of edges.values()) out.get(e.source)?.push(e.target);

    // layers: the longest path from a system nothing needs; a cycle is cut where the depth-first walk meets it again
    const layer = new Map<string, number>();
    const walking = new Set<string>();
    const depth = (id: string): number => {
        const known = layer.get(id);
        if (known !== undefined) return known;
        if (walking.has(id)) return 0;
        walking.add(id);
        const needers = [...edges.values()].filter((e) => e.target === id && e.source !== id).map((e) => e.source);
        const d = needers.length === 0 ? 0 : Math.max(...needers.map((n) => (walking.has(n) ? 0 : depth(n) + 1)));
        walking.delete(id);
        layer.set(id, d);
        return d;
    };
    for (const x of ordered) depth(x.id);

    // rows: by name in the first layer, then by the mean row of the systems that need them (one barycentre pass)
    const layers = Math.max(0, ...layer.values()) + 1;
    const row = new Map<string, number>();
    for (let l = 0; l < layers; l++) {
        const here = ordered.filter((x) => layer.get(x.id) === l);
        const centre = (id: string): number => {
            const rows = [...edges.values()]
                .filter((e) => e.target === id && row.has(e.source))
                .map((e) => row.get(e.source) ?? 0);
            return rows.length === 0 ? Number.MAX_SAFE_INTEGER : rows.reduce((a, b) => a + b, 0) / rows.length;
        };
        here.sort((a, b) => centre(a.id) - centre(b.id) || byText(a.name, b.name)).forEach((x, i) => row.set(x.id, i));
    }

    const nodes = ordered.map((x) => ({
        id: x.id,
        name: names.get(x.id) ?? x.id,
        state: x.state,
        components: s.components.filter((c) => c.system === x.id && c.state === 'Active').length,
        layer: layer.get(x.id) ?? 0,
        row: row.get(x.id) ?? 0,
    }));
    const rows = Math.max(0, ...Array.from({ length: layers }, (_, l) => nodes.filter((n) => n.layer === l).length));
    const sortedEdges = [...edges.values()]
        .map((e) => ({
            ...e,
            links: [...e.links].sort((a, b) => byText(`${a.source}${a.target}`, `${b.source}${b.target}`)),
        }))
        .sort((a, b) =>
            byText(`${names.get(a.source)}>${names.get(a.target)}`, `${names.get(b.source)}>${names.get(b.target)}`),
        );
    return { nodes, edges: sortedEdges, layers, rows };
}
