// What the App highlights or isolates (the prototype's App.tsx, its pure part): focus keys, emphasis, attack surface, the
// level of detail and the C4-style collapsing of the systems view.
import type { LandscapeIndex } from '../model/landscape-index';
import type { Analysis, CiaDim, ConnectionType, Finding } from '../model/types';
import type { Emphasis, Selection, SeverityCount } from './canvas';
import { CIA_COLOR } from './governance';
import { ancestors, representative, ROOT, type EdgeInfo, type TreeNode } from './graph';

/**
 * What a focus key highlights: a system id, `process:<id>`, `role:<id>`, `profile:<id>`, `risk:<id>`, `vendor:<id>` or `els:<a>,<b>`
 * (elements, `system:<id>` for a system's members).
 */
export function focusTargets(analysis: Analysis, key: string | null): { members: string[]; systems: string[] } {
    if (!key) return { members: [], systems: [] };
    const l = analysis.landscape;
    const sysMembers = (ids: string[]) => ids.flatMap((sid) => l.systems.find((x) => x.id === sid)?.members ?? []);
    if (key.startsWith('process:')) {
        const p = l.processes.find((x) => x.id === key.slice(8));
        return { members: sysMembers(p?.systems ?? []), systems: p?.systems ?? [] };
    }
    if (key.startsWith('role:') || key.startsWith('profile:')) {
        const roles = key.startsWith('role:')
            ? l.roles.filter((r) => r.id === key.slice(5))
            : l.roles.filter((r) => r.profiles.includes(key.slice(8)));
        const profs = key.startsWith('profile:')
            ? l.profiles.filter((p) => p.id === key.slice(8))
            : l.profiles.filter((p) => roles.some((r) => r.profiles.includes(p.id)));
        return {
            members: [
                ...new Set([
                    ...profs.flatMap((p) => p.elements),
                    ...roles.flatMap((r) => r.access.map((t) => t.split(':')[0] ?? t)),
                ]),
            ],
            systems: [],
        };
    }
    if (key.startsWith('els:')) {
        const ids = key.slice(4).split(',').filter(Boolean);
        const sys = ids.filter((x) => x.startsWith('system:')).map((x) => x.slice(7));
        return {
            members: [
                ...ids.filter((x) => !x.startsWith('system:')).map((x) => analysis.view?.map[x] ?? x),
                ...sysMembers(sys),
            ],
            systems: sys,
        };
    }
    if (key.startsWith('risk:')) {
        const r = l.risks.find((x) => x.id === key.slice(5));
        if (!r) return { members: [], systems: [] };
        const fromFindings = analysis.findings
            .filter((f) => f.risk === r.id)
            .flatMap((f) => f.refs)
            .filter((x) => l.elements.some((e) => e.id === x));
        return {
            members: [...new Set([...r.elements, ...fromFindings, ...sysMembers(r.systems)])],
            systems: r.systems,
        };
    }
    if (key.startsWith('vendor:')) {
        const v = l.vendors?.find((x) => x.id === key.slice(7));
        if (!v) return { members: [], systems: [] };
        return { members: [...new Set([...v.elements, ...sysMembers(v.systems)])], systems: v.systems };
    }
    return { members: sysMembers([key]), systems: [key] };
}

/** The elements an isolated focus shows (a focus key, or `aspect:<id>`), or null when nothing is isolated. */
export function focusSet(analysis: Analysis, key: string | null): Set<string> | null {
    if (!key) return null;
    if (key.startsWith('aspect:')) {
        const asp = analysis.landscape.aspects.find((x) => x.id === key.slice(7));
        return asp ? new Set([...asp.members, ...asp.gaps, ...(asp.target ? [asp.target] : [])]) : null;
    }
    const m = focusTargets(analysis, key).members;
    return m.length ? new Set(m) : null;
}

export interface EmphasisInput {
    analysis: Analysis;
    ix: LandscapeIndex;
    tree: Map<string, TreeNode>;
    collapsed: Set<string>;
    edges: EdgeInfo[];
    edgeMap: Map<string, EdgeInfo>;
    query: string;
    selection: Selection;
    systemFocus: string | null;
    aspectFocus: string | null;
    exposure: boolean;
    types: Set<ConnectionType>;
    aspectsOn: Set<string>;
}

/** What is highlighted, in the prototype's order: search, a focused system, a focused aspect, the selection, the attack surface. */
export function emphasis(i: EmphasisInput): Emphasis {
    const { analysis, tree, collapsed, edges } = i;
    const rep = (id: string) => representative(tree, collapsed, id);
    const withAncestors = (ids: Iterable<string>) => {
        const s = new Set<string>();
        for (const id of ids) {
            s.add(id);
            for (const a of ancestors(tree, id)) s.add(a);
        }
        return s;
    };
    const q = i.query.trim().toLowerCase();
    if (q) {
        const hits = analysis.landscape.elements
            .filter((e) =>
                [e.id, e.name, e.tech, e.owner, ...e.tags, ...e.ips].some((v) => v?.toLowerCase().includes(q)),
            )
            .map((e) => rep(e.id));
        const sysHits = analysis.landscape.systems
            .filter((s) => s.name.toLowerCase().includes(q) || s.id.includes(q))
            .flatMap((s) => s.members)
            .filter((x) => tree.has(x))
            .map(rep);
        hits.push(...sysHits);
        const zones = analysis.landscape.zones
            .filter((z) =>
                [z.id, z.name, ...z.cidrs, z.vlan ? `vlan ${z.vlan}` : ''].some((v) => v.toLowerCase().includes(q)),
            )
            .map((z) => z.id);
        return { nodes: withAncestors([...hits, ...zones]), edges: new Set(), hot: new Set(hits) };
    }
    const sf = focusTargets(analysis, i.systemFocus);
    if (sf.members.length && !i.selection) {
        const ids = sf.members.filter((x) => tree.has(x)).map(rep);
        const es = edges.filter((e) => e.connections.some((c) => ids.includes(rep(c.from)) || ids.includes(rep(c.to))));
        return {
            nodes: withAncestors([...ids, ...es.flatMap((e) => [e.source, e.target])]),
            edges: new Set(es.map((e) => e.id)),
            hot: new Set(ids),
        };
    }
    const fa = analysis.landscape.aspects.find((x) => x.id === i.aspectFocus);
    if (fa && !i.selection) {
        const ids = [...fa.members, ...fa.gaps, ...(fa.target ? [fa.target] : [])].filter((x) => tree.has(x)).map(rep);
        const es = edges.filter((e) => e.connections.some((c) => c.aspect === fa.id));
        return { nodes: withAncestors(ids), edges: new Set(es.map((e) => e.id)), hot: new Set(fa.gaps.map(rep)) };
    }
    const sel = i.selection;
    if (sel?.kind === 'node' && tree.has(sel.id)) {
        const id = sel.id;
        const es = edges.filter(
            (e) =>
                e.source === id ||
                e.target === id ||
                ancestors(tree, e.source).includes(id) ||
                ancestors(tree, e.target).includes(id),
        );
        const ids = [id, ...es.flatMap((e) => [e.source, e.target])];
        // descendants of a selected container stay visible
        const desc = (n: string): string[] => (tree.get(n)?.children ?? []).flatMap((c) => [c, ...desc(c)]);
        return { nodes: withAncestors([...ids, ...desc(id)]), edges: new Set(es.map((e) => e.id)) };
    }
    if (sel?.kind === 'edge') {
        const e = i.edgeMap.get(sel.id);
        if (e) return { nodes: withAncestors([e.source, e.target]), edges: new Set([e.id]) };
    }
    if (i.exposure) {
        const { hops, reached } = attackSurface(i);
        const hopsRep = new Map<string, number>();
        for (const [id, h] of hops) {
            const r = rep(id);
            hopsRep.set(r, Math.min(h, hopsRep.get(r) ?? 99));
        }
        const es = edges.filter((e) => e.connections.some((c) => reached.has(c.from) && reached.has(c.to)));
        return {
            nodes: withAncestors([...reached].map(rep)),
            edges: new Set(es.map((e) => e.id)),
            hot: new Set(Object.keys(analysis.exposed).map(rep)),
            hops: hopsRep,
        };
    }
    return {};
}

/**
 * Attack surface: the elements reachable from the internet and everything they talk to downstream, with the number of hops
 * (the untrusted elements themselves are part of it).
 */
export function attackSurface(i: Pick<EmphasisInput, 'analysis' | 'ix' | 'types' | 'aspectsOn'>): {
    hops: Map<string, number>;
    reached: Set<string>;
} {
    const l = i.analysis.landscape;
    const hops = new Map<string, number>();
    const untrusted = new Set(l.elements.filter((e) => e.zone && i.ix.trustOf(e) === 'untrusted').map((e) => e.id));
    const out = new Map<string, typeof l.connections>();
    for (const c of l.connections) {
        const list = out.get(c.from);
        if (list) list.push(c);
        else out.set(c.from, [c]);
    }
    const queue: string[] = [];
    for (const id of Object.keys(i.analysis.exposed)) {
        hops.set(id, 0);
        queue.push(id);
    }
    // breadth first: the array iterator also visits what is pushed while it runs
    for (const cur of queue) {
        for (const c of out.get(cur) ?? []) {
            if (hops.has(c.to) || untrusted.has(c.to)) continue;
            if (c.aspect ? !i.aspectsOn.has(c.aspect) : !i.types.has(c.type)) continue;
            hops.set(c.to, (hops.get(cur) ?? 0) + 1);
            queue.push(c.to);
        }
    }
    return { hops, reached: new Set([...hops.keys(), ...untrusted]) };
}

/** zones: only zone-to-zone traffic · systems: hide what runs inside hosts and clusters · all: everything open. */
export function levelCollapsed(tree: Map<string, TreeNode>, level: 'zones' | 'systems' | 'all'): Set<string> {
    const s = new Set<string>();
    for (const n of tree.values()) {
        if (n.id === ROOT || !n.children.length) continue;
        const hasSubZones = n.children.some((c) => tree.get(c)?.kind === 'zone');
        if (level === 'zones' && n.kind === 'zone' && !hasSubZones) s.add(n.id);
        if (level === 'systems' && n.kind === 'element') s.add(n.id);
    }
    return s;
}

/**
 * Systems view, C4-style: the boxes to close. Every system starts closed (one box each); opening one shows its components,
 * together with the boxes of parts it shares with other systems.
 */
export function systemGroups(systemsView: Analysis, open: string | null): Set<string> {
    return new Set(
        systemsView.landscape.zones
            .filter((z) => !(open && z.display?.systems.length === 1 && z.display.systems[0] === open))
            .map((z) => z.id),
    );
}

/** Containers marked `layout { collapsed }` start collapsed. */
export const defaultCollapsed = (a: Analysis): Set<string> =>
    new Set([...a.landscape.elements, ...a.landscape.zones].filter((x) => x.layout?.collapsed).map((x) => x.id));

/** Findings by referenced id, problem counts by id (accepted ones are listed, not counted), and the totals. */
export function indexFindings(findings: Finding[]): {
    byRef: Map<string, Finding[]>;
    severityByRef: Map<string, SeverityCount>;
    counts: SeverityCount;
} {
    const byRef = new Map<string, Finding[]>();
    const severityByRef = new Map<string, SeverityCount>();
    const counts: SeverityCount = { error: 0, warning: 0, info: 0 };
    for (const f of findings) {
        const refs = new Set(f.refs);
        for (const r of refs) {
            const list = byRef.get(r);
            if (list) list.push(f);
            else byRef.set(r, [f]);
        }
        if (f.accepted) continue; // covered by an accepted risk – listed, but not a problem
        counts[f.severity]++;
        for (const r of refs) {
            const c = severityByRef.get(r) ?? { error: 0, warning: 0, info: 0 };
            c[f.severity]++;
            severityByRef.set(r, c);
        }
    }
    return { byRef, severityByRef, counts };
}

/** Element colours by one protection-need dimension (Display → Colour by). */
export function tintBy(analysis: Analysis, dim: CiaDim): Map<string, string> {
    const m = new Map<string, string>();
    for (const e of analysis.landscape.elements) if (e.cia) m.set(e.id, CIA_COLOR[e.cia[dim]]);
    return m;
}
