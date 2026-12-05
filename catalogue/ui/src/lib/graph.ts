// The system map's content: systems as nodes, an edge where an active component of one system needs an active component of
// another. tarol-components' Graph lays it out (graphLayout: layers by the longest path, who needs left of what it needs).
// Pure and deterministic: the nodes sorted by name are the layout's tie order, the edges sorted by their systems' names.
import type { GraphEdge } from '@clorat/tarol-components';
import type { LinkKind, SoftwareSystemState } from './api';
import type { Snapshot } from './landscape';

export interface MapNode {
    readonly id: string;
    readonly name: string;
    readonly state: SoftwareSystemState;
    /** Active components. */
    readonly components: number;
}

export interface MapEdge extends GraphEdge {
    /** The component links it stands for: `source component -> target component (kind)`. */
    readonly links: readonly { readonly source: string; readonly target: string; readonly kind: LinkKind }[];
}

export interface SystemMap {
    /** By name. */
    readonly nodes: readonly MapNode[];
    /** One per pair of systems, by their names. */
    readonly edges: readonly MapEdge[];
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
    const nodes = [...s.systems]
        .sort((a, b) => byText(a.name, b.name))
        .map((x) => ({
            id: x.id,
            name: x.name,
            state: x.state,
            components: s.components.filter((c) => c.system === x.id && c.state === 'Active').length,
        }));
    const sortedEdges = [...edges.values()]
        .map((e) => ({
            ...e,
            links: [...e.links].sort((a, b) => byText(`${a.source}${a.target}`, `${b.source}${b.target}`)),
        }))
        .sort((a, b) =>
            byText(`${names.get(a.source)}>${names.get(a.target)}`, `${names.get(b.source)}>${names.get(b.target)}`),
        );
    return { nodes, edges: sortedEdges };
}
