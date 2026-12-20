// Infrastructure dependency as a graph (D-103, graph-views.md §2.4, option A): top-down layers from the technical systems to
// the power supply. A technical system's applications and data stores (D-27) run on hosts (D-28): virtual machines on a
// cluster or a server, a cluster on its members (D-72), servers on equipment for power, network and storage (D-74), equipment
// on equipment; partners (D-75) are framed together. Laid out for this graph: one band per layer, each node under the middle
// of what depends on it; its pins on the bottom edge are typed by what it needs (runs on, cluster member, network, storage,
// power). It must stay readable with far more items than the seed (the owner, D-103): in a layer with more than
// `crowded` items, the items of one parent (a system's applications, the virtual machines on one cluster, one kind of
// equipment) fold into one node, which opens when its frame's chevron is pressed. Pure, so it is tested without a server.
import type {
    ApplicationsRow,
    ClusterMembersRow,
    DataStoresRow,
    EquipmentListRow,
    HostsRow,
    TechnicalSystemsRow,
} from './api';
import type { Texts } from './processgraph';
import type { Edge, Group, LegendEntry, Node, Pin, Scene } from './graph/scene';

export interface InfraInput {
    readonly systems: readonly Pick<TechnicalSystemsRow, 'id' | 'name' | 'parent' | 'state'>[];
    readonly applications: readonly Pick<ApplicationsRow, 'id' | 'name' | 'system' | 'hosts' | 'state'>[];
    readonly stores: readonly Pick<DataStoresRow, 'id' | 'name' | 'system' | 'hosts' | 'state'>[];
    readonly hosts: readonly Pick<
        HostsRow,
        'id' | 'name' | 'kind' | 'runsOn' | 'state' | 'operatingSystemName' | 'providerName'
    >[];
    readonly members: readonly Pick<ClusterMembersRow, 'id' | 'memberOf' | 'dependsOn'>[];
    readonly equipment: readonly Pick<
        EquipmentListRow,
        'id' | 'name' | 'kind' | 'model' | 'dependsOn' | 'redundantWith' | 'state'
    >[];
}

/** What a dependency is for: the colour of its edge and the type of the pins at its ends. */
export type Need = 'compute' | 'member' | 'network' | 'storage' | 'power';

interface Item {
    readonly id: string;
    readonly name: string;
    readonly layer: number;
    readonly kind: string;
    readonly sub: string;
    readonly href: string;
    /** What it folds into when its layer is crowded: its system, the host it runs on, its kind. */
    readonly parent: string;
    readonly parentName: string;
}

/** The layers, top to bottom; their names are `graph.infra.layer.<n>`. */
export const LAYERS = 8;

const supplyOf = (kind: string): Need =>
    kind === 'Ups' || kind === 'Pdu' ? 'power' : kind === 'SanStorage' || kind === 'SanSwitch' ? 'storage' : 'network';

/** Every item with its layer, and every dependency as [dependent, dependency, need]. */
export function items(input: InfraInput, t: Texts): { items: Map<string, Item>; deps: [string, string, Need][] } {
    const all = new Map<string, Item>();
    const parentOf = new Map(input.systems.map((s) => [s.id, s.parent]));
    const top = (s: string): string => {
        let x = s;
        for (let i = 0; i < 20; i++) {
            const p = parentOf.get(x) ?? null;
            if (p === null) break;
            x = p;
        }
        return x;
    };
    const systemName = new Map(input.systems.map((s) => [s.id, s.name]));
    const hosts = input.hosts.filter((h) => h.state !== 'Retired');
    const hostName = new Map(hosts.map((h) => [h.id, h.name]));
    const components = [
        ...input.applications.filter((a) => a.state !== 'Retired').map((a) => ({ ...a, what: 'application' as const })),
        ...input.stores.filter((s) => s.state !== 'Retired').map((s) => ({ ...s, what: 'store' as const })),
    ].filter((c) => c.hosts.length > 0);
    const deps: [string, string, Need][] = [];
    for (const c of components) {
        const sys = top(c.system);
        all.set(c.id, {
            id: c.id,
            name: c.name,
            layer: 1,
            kind: t(c.what === 'application' ? 'graph.data.application' : 'graph.infra.store'),
            sub: systemName.get(c.system) ?? '',
            href: c.what === 'application' ? `#/applications/${c.id}` : `#/data-stores/${c.id}`,
            parent: sys,
            parentName: systemName.get(sys) ?? sys,
        });
        if (!all.has(sys))
            all.set(sys, {
                id: sys,
                name: systemName.get(sys) ?? sys,
                layer: 0,
                kind: t('graph.infra.system'),
                sub: '',
                href: `#/technical-systems/${sys}`,
                parent: 'systems',
                parentName: '',
            });
        deps.push([sys, c.id, 'compute']);
        for (const h of c.hosts) deps.push([c.id, h, 'compute']);
    }
    const memberOf = new Map(input.members.map((m) => [m.id, m.memberOf]));
    for (const h of hosts) {
        const layer = h.kind === 'Virtual' || h.kind === 'Container' ? 2 : h.kind === 'Cluster' ? 3 : 4;
        const on = h.runsOn ?? memberOf.get(h.id) ?? null;
        all.set(h.id, {
            id: h.id,
            name: h.name,
            layer,
            kind: t(`enum.HostKind.${h.kind}`),
            sub:
                h.kind === 'Cloud' || h.kind === 'Container'
                    ? (h.providerName ?? h.operatingSystemName ?? '')
                    : (h.operatingSystemName ?? ''),
            href: `#/hosts/${h.id}`,
            parent: on ?? `kind:${h.kind}`,
            parentName: on === null ? t(`enum.HostKind.${h.kind}`) : (hostName.get(on) ?? on),
        });
        if (h.runsOn !== null) deps.push([h.id, h.runsOn, 'compute']);
    }
    for (const m of input.members) {
        if (m.memberOf !== null && all.has(m.id)) deps.push([m.memberOf, m.id, 'member']);
        for (const d of m.dependsOn) deps.push([m.id, d, 'network']);
    }
    const kinds = new Map(input.equipment.map((e) => [e.id, e.kind]));
    for (const e of input.equipment.filter((x) => x.state !== 'Retired')) {
        const layer = e.kind === 'Ups' ? 7 : e.kind === 'Pdu' ? 6 : 5;
        all.set(e.id, {
            id: e.id,
            name: e.name,
            layer,
            kind: t(`enum.EquipmentKind.${e.kind}`),
            sub: e.model ?? '',
            href: `#/equipment/${e.id}`,
            parent: `kind:${e.kind}`,
            parentName: t(`enum.EquipmentKind.${e.kind}`),
        });
        for (const d of e.dependsOn) deps.push([e.id, d, supplyOf(kinds.get(d) ?? '')]);
    }
    // a host's dependency is typed by what the equipment supplies (the members list names them all "depends on")
    const typed = deps.map(([a, b, need]): [string, string, Need] =>
        need === 'network' && kinds.has(b) ? [a, b, supplyOf(kinds.get(b) ?? '')] : [a, b, need],
    );
    return { items: all, deps: typed.filter(([a, b]) => all.has(a) && all.has(b) && a !== b) };
}

export function legend(t: Texts): LegendEntry[] {
    return (['compute', 'member', 'network', 'storage', 'power'] as const).map((n) => ({
        type: n,
        label: t(`graph.infra.need.${n}`),
    }));
}

const NW = 190,
    NH = 64,
    GAP = 18,
    GROUP_GAP = 40,
    BAND = NH + 92;

/**
 * Option A: the layers top-down. `toggled` are the folds the person opened (in a crowded layer) or closed (elsewhere);
 * `crowded` is how many items a layer holds before its parents' items fold.
 */
export function infraLayers(input: InfraInput, toggled: ReadonlySet<string>, t: Texts, crowded = 14): Scene {
    const { items: all, deps } = items(input, t);
    const byLayer = (k: number): Item[] => [...all.values()].filter((i) => i.layer === k);
    // folded: a parent's items in a crowded layer, unless opened; elsewhere, only if closed
    const folded = new Set<string>();
    for (let k = 0; k < LAYERS; k++) {
        const row = byLayer(k);
        const parents = new Map<string, Item[]>();
        for (const i of row) parents.set(i.parent, [...(parents.get(i.parent) ?? []), i]);
        for (const [p, list] of parents) {
            if (list.length < 2) continue;
            const key = `fold:${k}:${p}`;
            if (row.length > crowded !== toggled.has(key)) folded.add(key);
        }
    }
    // where each item is drawn: itself, or its fold
    const holder = new Map<string, string>();
    for (const i of all.values()) {
        const key = `fold:${i.layer}:${i.parent}`;
        holder.set(i.id, folded.has(key) ? key : i.id);
    }
    const edgesRaw = new Map<string, [string, string, Need]>();
    for (const [a, b, need] of deps) {
        const ha = holder.get(a) ?? a,
            hb = holder.get(b) ?? b;
        if (ha !== hb) edgesRaw.set(`${ha}>${hb}>${need}`, [ha, hb, need]);
    }
    const shown = new Map<
        string,
        {
            id: string;
            layer: number;
            title: string;
            kind: string;
            sub: string;
            href: string | null;
            parent: string;
            parentName: string;
            count: number;
        }
    >();
    for (const i of all.values()) {
        const h = holder.get(i.id) ?? i.id;
        const prev = shown.get(h);
        if (h === i.id)
            shown.set(h, {
                id: h,
                layer: i.layer,
                title: i.name,
                kind: i.kind,
                sub: i.sub,
                href: i.href,
                parent: i.parent,
                parentName: i.parentName,
                count: 1,
            });
        else
            shown.set(h, {
                id: h,
                layer: i.layer,
                title: t('graph.infra.folded', { count: (prev?.count ?? 0) + 1, name: i.parentName }),
                kind: t(`graph.infra.layer.${i.layer}`),
                sub: '',
                href: null,
                parent: i.parent,
                parentName: i.parentName,
                count: (prev?.count ?? 0) + 1,
            });
    }
    // each node's pins: what it needs on the bottom edge (one per need), one on top for what depends on it
    const needs = new Map<string, Need[]>();
    for (const [a, , need] of edgesRaw.values()) needs.set(a, [...new Set([...(needs.get(a) ?? []), need])]);
    const supplied = new Map<string, Need>();
    for (const [, b, need] of edgesRaw.values())
        supplied.set(b, need === 'member' ? 'member' : (supplied.get(b) ?? need));

    // place layer by layer: parents' blocks side by side, each item under the middle of what depends on it
    const nodes: Node[] = [],
        groups: Group[] = [];
    const placed = new Map<string, Node>();
    const above = (id: string): string[] => [...edgesRaw.values()].filter(([, b]) => b === id).map(([a]) => a);
    const centre = (n: Node): number => n.x + n.w / 2;
    const want = (id: string): number => {
        const xs = above(id).flatMap((a) => {
            const n = placed.get(a);
            return n ? [centre(n)] : [];
        });
        return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : Number.MAX_SAFE_INTEGER / 2;
    };
    const rows: { k: number; width: number; blocks: { parent: string; ids: string[] }[] }[] = [];
    for (let k = 0; k < LAYERS; k++) {
        const ids = [...shown.values()].filter((s) => s.layer === k);
        if (ids.length === 0) continue;
        const blocks = new Map<string, string[]>();
        for (const s of ids) blocks.set(s.parent, [...(blocks.get(s.parent) ?? []), s.id]);
        const list = [...blocks.entries()].map(([parent, members]) => ({
            parent,
            ids: members.sort((a, b) => want(a) - want(b) || a.localeCompare(b)),
        }));
        const blockWant = (b: { ids: string[] }): number =>
            b.ids.reduce((s, id) => s + Math.min(want(id), 1e6), 0) / b.ids.length;
        list.sort((a, b) => blockWant(a) - blockWant(b) || a.parent.localeCompare(b.parent));
        const width =
            list.reduce((s, b) => s + b.ids.length * (NW + GAP) - GAP, 0) + GROUP_GAP * Math.max(0, list.length - 1);
        rows.push({ k, width, blocks: list });
        let x = -width / 2;
        const y = k * BAND + 40;
        for (const b of list) {
            const x0 = x;
            for (const id of b.ids) {
                const s = shown.get(id);
                if (!s) continue;
                const down = needs.get(id) ?? [];
                const pins: Pin[] = down.map((need, j) => ({
                    id: `need:${need}`,
                    label: '',
                    side: 'bottom',
                    at: NW / 2 + (j - (down.length - 1) / 2) * 22,
                    type: need,
                }));
                if (supplied.has(id))
                    pins.push({ id: 'up', label: '', side: 'top', at: NW / 2, type: supplied.get(id) ?? 'compute' });
                const tone = k === 0 ? 'core' : k <= 4 ? 'server' : (supplied.get(id) ?? 'network');
                const n: Node = {
                    id,
                    x,
                    y,
                    w: NW,
                    h: NH,
                    kind: s.kind,
                    title: s.title,
                    sub: s.sub,
                    href: s.href,
                    pins,
                    shape: 'chip',
                    freePins: true,
                    tone,
                    details: {
                        kind: s.kind,
                        title: s.title,
                        rows: [
                            [
                                t('graph.infra.dependsOn'),
                                [...edgesRaw.values()]
                                    .filter(([a]) => a === id)
                                    .map(([, bb]) => shown.get(bb)?.title ?? bb)
                                    .join(', ') || '–',
                            ],
                            [
                                t('graph.infra.neededBy'),
                                above(id)
                                    .map((a) => shown.get(a)?.title ?? a)
                                    .join(', ') || '–',
                            ],
                        ],
                        links: s.href ? [{ label: t('graph.open', { name: s.title }), href: s.href }] : [],
                    },
                };
                nodes.push(n);
                placed.set(id, n);
                x += NW + GAP;
            }
            const fold = `fold:${k}:${b.parent}`;
            const isFold = folded.has(fold);
            // a frame around a parent's items (or around its fold), with the chevron that folds or opens them
            if (k > 0 && (b.ids.length > 1 || isFold)) {
                const name = shown.get(b.ids[0] ?? '')?.parentName ?? b.parent;
                groups.push({
                    id: fold,
                    x: x0 - 8,
                    y: y - 26,
                    w: x - GAP - x0 + 16,
                    h: NH + 34,
                    title: name,
                    tone: 'equipment',
                    collapsible: true,
                    collapsed: isFold,
                });
            }
            x += GROUP_GAP - GAP;
        }
    }
    // redundant partners (D-75), framed together when both are drawn on their own
    for (const e of input.equipment) {
        const a = placed.get(e.id),
            b = e.redundantWith === null ? undefined : placed.get(e.redundantWith);
        if (!a || a.y !== b?.y) continue;
        const x0 = Math.min(a.x, b.x),
            x1 = Math.max(a.x, b.x) + NW;
        groups.push({ id: `pair:${e.id}`, x: x0 - 4, y: a.y - 4, w: x1 - x0 + 8, h: NH + 8, title: '', tone: 'peer' });
    }
    // the layer bands behind everything
    const left = Math.min(0, ...nodes.map((n) => n.x)) - 200,
        right = Math.max(0, ...nodes.map((n) => n.x + n.w)) + 40;
    const bands: Group[] = rows.map((r) => ({
        id: `layer:${r.k}`,
        x: left,
        y: r.k * BAND + 4,
        w: right - left,
        h: BAND - 12,
        title: t(`graph.infra.layer.${r.k}`),
        tone: '#94a3b8',
        band: true,
    }));
    const edges: Edge[] = [...edgesRaw.values()].map(([a, b, need]) => ({
        id: `dep:${a}>${b}>${need}`,
        from: [a, `need:${need}`] as const,
        to: [b, 'up'] as const,
        type: need,
        summary: t(`graph.infra.need.${need}`),
        details: {
            kind: t(`graph.infra.need.${need}`),
            title: `${shown.get(a)?.title ?? a} → ${shown.get(b)?.title ?? b}`,
            rows: [],
            links: [],
        },
    }));
    return { nodes, edges, groups: [...bands, ...groups], legend: legend(t) };
}
