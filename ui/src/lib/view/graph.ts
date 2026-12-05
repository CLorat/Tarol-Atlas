import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api';
import { formatPorts } from '../model/net';
import type { Analysis, Aspect, Connection, ConnectionType, Element, Zone } from '../model/types';

// ---------------------------------------------------------------------------
// Visual tree: zones contain zones and elements, elements contain the elements
// running on them (as long as they stay in the same network zone).
// ---------------------------------------------------------------------------

export const ROOT = '__root__';

export interface TreeNode {
    id: string;
    kind: 'zone' | 'element';
    parent: string; // ROOT for top level
    children: string[];
    depth: number;
    zone?: Zone;
    element?: Element;
}

/** Which systems are shown: `only` (if not empty) wins over `hidden`. */
export interface SystemFilter {
    hidden: Set<string>;
    only: Set<string>;
    /** With `only`: also show the direct neighbours of the selected systems. */
    neighbours: boolean;
    /** Show elements marked `layout: { hidden: true }`. */
    showHidden: boolean;
    /** Isolated focus (a selected system, process, role, risk …): only these (+ neighbours). Wins over only / hidden. */
    focus?: Set<string> | null;
}

/** Elements to draw, or null when nothing is filtered. Hosts of visible elements are kept by buildTree. */
export function visibleElements(a: Analysis, f: SystemFilter): Set<string> | null {
    const els = a.landscape.elements;
    const marked = els.some((e) => e.layout?.hidden);
    const focus = f.focus?.size ? f.focus : null;
    if (!focus && !f.only.size && !f.hidden.size && (f.showHidden || !marked)) return null;
    const vis = new Set<string>();
    const allowed = (e: Element) => f.showHidden || !e.layout?.hidden || !!focus?.has(e.id);
    for (const e of els) {
        if (!allowed(e)) continue;
        if (focus) {
            if (focus.has(e.id)) vis.add(e.id);
        } else if (
            f.only.size
                ? e.systems.some((s) => f.only.has(s))
                : !(e.systems.length && e.systems.every((s) => f.hidden.has(s)))
        )
            vis.add(e.id);
    }
    if ((focus || f.only.size) && f.neighbours) {
        const byId = new Map(els.map((e) => [e.id, e]));
        const extra = new Set<string>();
        for (const c of a.landscape.connections) {
            if (c.aspect) continue;
            for (const [x, y] of [
                [c.from, c.to],
                [c.to, c.from],
            ] as const) {
                const other = byId.get(y);
                if (vis.has(x) && other && allowed(other) && !other.systems.some((s) => f.hidden.has(s))) extra.add(y);
            }
        }
        extra.forEach((id) => vis.add(id));
    }
    return vis;
}

export function buildTree(a: Analysis, visible: Set<string> | null = null): Map<string, TreeNode> {
    const { zones, connections } = a.landscape;
    const tree = new Map<string, TreeNode>();
    tree.set(ROOT, { id: ROOT, kind: 'zone', parent: '', children: [], depth: -1 });
    const elById = new Map(a.landscape.elements.map((e) => [e.id, e]));
    const zoneIds = new Set(zones.map((z) => z.id));
    // keep what runs a visible element (host, cluster …) so it has somewhere to sit
    const keep: Set<string> | null = visible ? new Set<string>() : null;
    if (visible && keep) {
        for (const id of visible) {
            let e = elById.get(id);
            for (let n = 0; e && n < 64 && !keep.has(e.id); n++) {
                keep.add(e.id);
                e = e.parent ? elById.get(e.parent) : undefined;
            }
        }
    }
    const elements = keep ? a.landscape.elements.filter((e) => keep.has(e.id)) : a.landscape.elements;

    for (const z of zones) {
        tree.set(z.id, {
            id: z.id,
            kind: 'zone',
            parent: z.parent && zoneIds.has(z.parent) ? z.parent : ROOT,
            children: [],
            depth: 0,
            zone: z,
        });
    }
    for (const e of elements) {
        const p = e.parent ? elById.get(e.parent) : undefined;
        const parent = p && p.zone === e.zone ? p.id : (e.zone ?? ROOT);
        tree.set(e.id, { id: e.id, kind: 'element', parent, children: [], depth: 0, element: e });
    }
    for (const n of tree.values()) if (n.id !== ROOT) tree.get(n.parent)?.children.push(n.id);

    // Drop purely logical groupings that ended up empty (e.g. a "system" whose
    // parts all live in other zones) and have no connections of their own.
    const connected = new Set(connections.flatMap((c) => [c.from, c.to]));
    for (const n of [...tree.values()]) {
        if (n.kind === 'element' && n.children.length === 0 && !n.element?.zone && !connected.has(n.id)) {
            tree.delete(n.id);
            const p = tree.get(n.parent);
            if (p) p.children = p.children.filter((c) => c !== n.id);
        }
    }
    // when filtering, zones left without anything in them disappear too
    if (keep) {
        const empty = (id: string): boolean => {
            const n = nodeOf(tree, id);
            n.children = n.children.filter((c) => !(nodeOf(tree, c).kind === 'zone' && empty(c)));
            return n.kind === 'zone' && n.children.length === 0;
        };
        empty(ROOT);
        const reachable = new Set<string>();
        const walk = (id: string) => {
            reachable.add(id);
            nodeOf(tree, id).children.forEach(walk);
        };
        walk(ROOT);
        for (const id of [...tree.keys()]) if (!reachable.has(id)) tree.delete(id);
    }
    const setDepth = (id: string, d: number) => {
        const n = nodeOf(tree, id);
        n.depth = d;
        for (const c of n.children) setDepth(c, d + 1);
    };
    setDepth(ROOT, -1);
    return tree;
}

/** The node `id`, which the caller knows is in the tree. */
export function nodeOf(tree: Map<string, TreeNode>, id: string): TreeNode {
    const n = tree.get(id);
    if (!n) throw new Error(`not in the tree: ${id}`);
    return n;
}

export function ancestors(tree: Map<string, TreeNode>, id: string): string[] {
    const out: string[] = [];
    let n = tree.get(id);
    while (n?.parent && n.parent !== ROOT) {
        out.push(n.parent);
        n = tree.get(n.parent);
    }
    return out;
}

/** The node that represents `id` on screen, given the set of collapsed containers. */
export function representative(tree: Map<string, TreeNode>, collapsed: Set<string>, id: string): string {
    let rep = id;
    for (const a of ancestors(tree, id)) if (collapsed.has(a)) rep = a;
    return rep;
}

export function countDescendants(tree: Map<string, TreeNode>, id: string): number {
    const n = tree.get(id);
    if (!n) return 0;
    return n.children.reduce((s, c) => s + 1 + countDescendants(tree, c), 0);
}

// ---------------------------------------------------------------------------
// ELK layout
// ---------------------------------------------------------------------------

export const NODE_W = 220;
/** A collapsed system in the systems view: a C4-style box with name and description. */
export const SYSTEM_BOX_W = 250;
export const SYSTEM_BOX_H = 112;
export const HEADER_H = 46;
export const ROW_H = 18;
export const ZONE_HEADER = 34;
export const BADGE_H = 22;

/** Interfaces drawn on the node (aspect-generated ones are only listed in the sidebar). */
export const visibleInterfaces = (e: Element, show = true): Element['interfaces'] =>
    show ? e.interfaces.filter((i) => !i.aspect) : [];

export interface AspectBadge {
    aspect: Aspect;
    gap: boolean;
}

export function aspectBadges(a: Analysis): Map<string, AspectBadge[]> {
    const out = new Map<string, AspectBadge[]>();
    const push = (id: string, b: AspectBadge) => {
        const list = out.get(id);
        if (list) list.push(b);
        else out.set(id, [b]);
    };
    for (const asp of a.landscape.aspects) {
        asp.members.forEach((m) => {
            push(m, { aspect: asp, gap: false });
        });
        asp.gaps.forEach((g) => {
            push(g, { aspect: asp, gap: true });
        });
    }
    return out;
}

export interface EdgeInfo {
    id: string;
    source: string;
    target: string;
    targetPort?: string;
    /** Laid out target → source, because the flow goes against the declared zone order. */
    reversed: boolean;
    connections: Connection[];
    types: ConnectionType[];
    label: string;
}

export interface ViewState {
    collapsed: Set<string>;
    types: Set<ConnectionType>;
    /** Cross-cutting aspects whose generated connections are drawn. */
    aspects: Set<string>;
    direction: 'RIGHT' | 'DOWN';
    spacing?: 'compact' | 'normal' | 'wide';
    /** Presentation (default: all shown). */
    interfaces?: boolean;
    edgeLabels?: boolean;
    aspectBadges?: boolean;
}

const textWidth = (s: string, px = 6.4) => Math.ceil(s.length * px) + 8;

export function edgeLabel(cs: Connection[]): string {
    const c = cs.length === 1 ? cs[0] : undefined;
    if (c) {
        const port = c.ports.length ? formatPorts(c.ports) : '';
        return [c.app ?? c.protocol, port].filter(Boolean).join(':');
    }
    const ports = [...new Set(cs.map((c) => formatPorts(c.ports)))];
    return ports.length <= 2 ? `${cs.length}× :${ports.join(',')}` : `${cs.length} connections`;
}

/**
 * Zones are laid out left → right (or top → bottom) in the order they are declared.
 * Returns the position of every zone in a depth-first walk of the zone tree.
 */
export function zoneRanks(a: Analysis): Map<string, number> {
    const ranks = new Map<string, number>();
    const zones = a.landscape.zones;
    const walk = (parent: string | undefined) => {
        for (const z of zones.filter((x) => x.parent === parent)) {
            ranks.set(z.id, ranks.size);
            walk(z.id);
        }
    };
    walk(undefined);
    for (const z of zones) if (!ranks.has(z.id)) ranks.set(z.id, ranks.size);
    return ranks;
}

export function buildEdges(a: Analysis, tree: Map<string, TreeNode>, view: ViewState): EdgeInfo[] {
    const groups = new Map<string, EdgeInfo>();
    const ranks = zoneRanks(a);
    const rankOf = (id: string) => {
        const n = tree.get(id);
        const z = n?.kind === 'zone' ? id : n?.element?.zone;
        return z !== undefined ? (ranks.get(z) ?? -1) : -1;
    };
    for (const c of a.landscape.connections) {
        if (c.aspect ? !view.aspects.has(c.aspect) : !view.types.has(c.type)) continue;
        if (!tree.has(c.from) || !tree.has(c.to)) continue;
        const s = representative(tree, view.collapsed, c.from);
        const t = representative(tree, view.collapsed, c.to);
        if (s === t) continue;
        if (ancestors(tree, s).includes(t) || ancestors(tree, t).includes(s)) continue;
        const rs = rankOf(s);
        const rt = rankOf(t);
        const reversed = rs >= 0 && rt >= 0 && rs > rt;
        // the interface's connector; a reversed edge uses its mirror on the east side (see `connectors`)
        const port = view.interfaces !== false && t === c.to && c.toInterface ? `${c.to}::${c.toInterface}` : undefined;
        const key = `${s}|${t}|${port ?? ''}`;
        let g = groups.get(key);
        if (!g) {
            g = {
                id: `e${String(groups.size)}`,
                source: s,
                target: t,
                ...(port ? { targetPort: port } : {}),
                reversed,
                connections: [],
                types: [],
                label: '',
            };
            groups.set(key, g);
        }
        g.connections.push(c);
        if (!g.types.includes(c.type)) g.types.push(c.type);
    }
    for (const g of groups.values()) g.label = edgeLabel(g.connections);
    return [...groups.values()];
}

/**
 * Where an edge leaves and enters, as ELK ports. Every edge on an element ends at a connector: the target at its
 * interface's row (west, or the row's east mirror `…#e` when the edge is laid out backwards) or, without an interface,
 * at an inbound connector in the header (`#in-w` / `#in-e`); the source at an outbound connector in the header (`#out-e`,
 * or `#out-w` backwards). Zones (collapsed or not) have no connectors. ELK lays a reversed edge out target → source.
 */
export function connectors(
    tree: Map<string, TreeNode>,
    e: EdgeInfo,
): { elkSource: string; elkTarget: string; ports: [node: string, port: string][] } {
    const isElement = (id: string) => tree.get(id)?.kind === 'element';
    const ports: [string, string][] = [];
    const at = (node: string, port: string): string => {
        if (!isElement(node)) return node;
        ports.push([node, port]);
        return port;
    };
    const inbound = (east: boolean) =>
        e.targetPort
            ? at(e.target, east ? `${e.targetPort}#e` : e.targetPort)
            : at(e.target, `${e.target}#in-${east ? 'e' : 'w'}`);
    return e.reversed
        ? { elkSource: inbound(true), elkTarget: at(e.source, `${e.source}#out-w`), ports }
        : { elkSource: at(e.source, `${e.source}#out-e`), elkTarget: inbound(false), ports };
}

/** What a connector port is: an interface row (`element::iface`, `…#e`), or the header's inbound or outbound one. */
export const connectorKind = (port: string): 'in' | 'out' | 'iface' =>
    port.includes('::') ? 'iface' : port.endsWith('#out-e') || port.endsWith('#out-w') ? 'out' : 'in';

/**
 * Above this many edges the layout switches to ELK's fast settings (Brandes–Köpf node placement, greedy cycle breaking,
 * one crossing-minimisation pass, no model order) and reserves no space for edge labels; the canvas then draws a label
 * only on a selected or highlighted edge. Measured on the synthetic 500 elements / 2000 connections landscape
 * (e2e/perf-landscape.ts) in Node: the default settings take 37 s, the fast ones 3 s, and 4 s with labels. Graphs below
 * the threshold keep the prototype's settings, so their pictures stay the same.
 */
export const LARGE_GRAPH_EDGES = 600;

export const isLargeGraph = (edges: readonly EdgeInfo[]): boolean => edges.length > LARGE_GRAPH_EDGES;

/** What runs ELK: in the app a web worker (elk-engine.ts), in tests the bundled ELK. */
export interface LayoutEngine {
    layout(graph: ElkNode): Promise<ElkNode>;
}

export interface LayoutResult {
    graph: ElkNode;
    /** The fallback was needed: interface ports are not at their rows (see `layout`). */
    freePorts: boolean;
}

export async function layout(
    engine: LayoutEngine,
    a: Analysis,
    tree: Map<string, TreeNode>,
    view: ViewState,
    edges: EdgeInfo[],
): Promise<LayoutResult> {
    const badges = aspectBadges(a);
    // interface ports sit at their row; `free` is the fallback below
    let fixedPorts: Record<string, string> = { 'elk.portConstraints': 'FIXED_POS' };
    const column = (id: string): Record<string, string> => {
        const n = nodeOf(tree, id);
        const c = (n.element ?? n.zone)?.layout?.column;
        return c ? { 'elk.layered.layering.layerConstraint': c === 'first' ? 'FIRST' : 'LAST' } : {};
    };
    const ends = edges.map((e) => connectors(tree, e));
    const extra = new Map<string, Set<string>>();
    for (const c of ends)
        for (const [node, port] of c.ports) {
            if (port.includes('::') && !port.endsWith('#e')) continue; // the west interface ports always exist
            const set = extra.get(node);
            if (set) set.add(port);
            else extra.set(node, new Set([port]));
        }
    const toElk = (id: string): ElkNode => {
        const n = nodeOf(tree, id);
        const isCollapsed = view.collapsed.has(id);
        const showChildren = n.children.length > 0 && !isCollapsed;
        const ifaces = n.element ? visibleInterfaces(n.element, view.interfaces !== false) : [];
        const badgeH = view.aspectBadges !== false && badges.has(id) ? BADGE_H : 0;
        const rowY = (idx: number) => (showChildren ? ZONE_HEADER + 4 : HEADER_H) + idx * ROW_H + ROW_H / 2 - 4;
        const ports: NonNullable<ElkNode['ports']> = ifaces.map((i, idx) => ({
            id: `${id}::${i.id}`,
            width: 8,
            height: 8,
            x: -4,
            y: rowY(idx),
            layoutOptions: { 'elk.port.side': 'WEST' },
        }));
        // the connectors the edges need besides those: east mirrors of interface rows and the header's in / out
        const headerY = showChildren ? ZONE_HEADER / 2 : HEADER_H / 2;
        let eastX = NODE_W;
        const east = (port: string, y: number) => ({
            id: port,
            width: 8,
            height: 8,
            x: eastX - 4,
            y,
            layoutOptions: { 'elk.port.side': 'EAST', 'elk.port.borderOffset': '-4' },
        });
        const addExtra = (width: number) => {
            eastX = width;
            for (const port of [...(extra.get(id) ?? [])].sort()) {
                if (port.endsWith('#e')) {
                    const idx = ifaces.findIndex((i) => `${id}::${i.id}#e` === port);
                    ports.push(east(port, idx >= 0 ? rowY(idx) : headerY));
                } else {
                    const y = headerY + (port.includes('#in-') ? -10 : 2);
                    if (port.endsWith('-e')) ports.push(east(port, y));
                    else
                        ports.push({
                            id: port,
                            width: 8,
                            height: 8,
                            x: -4,
                            y,
                            layoutOptions: { 'elk.port.side': 'WEST' },
                        });
                }
            }
            return ports;
        };
        if (n.kind === 'zone' && showChildren && n.zone) {
            const z = n.zone;
            const minW =
                textWidth(`${z.name} · VLAN ${z.vlan ?? ''}`, 8.2) +
                textWidth(`${z.trust} trust · micro-segmented · ${z.cidrs.join(', ')}`, 6.4) +
                60;
            return {
                id,
                layoutOptions: {
                    ...column(id),
                    'elk.padding': `[top=${ZONE_HEADER + 12},left=18,bottom=18,right=18]`,
                    'elk.nodeSize.minimum': `(${Math.max(240, minW)}, 80)`,
                    'elk.nodeSize.constraints': 'MINIMUM_SIZE',
                },
                children: n.children.map(toElk),
            };
        }
        if (showChildren && n.element) {
            const minW =
                textWidth(n.element.name, 8) +
                textWidth([n.element.kind, n.element.tech].filter(Boolean).join(' · ')) +
                80;
            return {
                id,
                ports: addExtra(Math.max(220, minW)),
                layoutOptions: {
                    ...column(id),
                    'elk.padding': `[top=${ZONE_HEADER + 10 + ifaces.length * ROW_H},left=16,bottom=${14 + badgeH},right=16]`,
                    ...fixedPorts,
                    'elk.nodeSize.minimum': `(${Math.max(220, minW)}, 80)`,
                    'elk.nodeSize.constraints': 'MINIMUM_SIZE',
                },
                children: n.children.map(toElk),
            };
        }
        // leaf (or collapsed container)
        const sub = [n.element?.tech ?? n.element?.kind, n.element?.owner].filter(Boolean).join(' · ');
        const titleW = Math.max(textWidth(n.element?.name ?? n.zone?.name ?? id, 7.5), textWidth(sub, 6.2)) + 70;
        const width = n.zone?.display ? SYSTEM_BOX_W : Math.max(NODE_W, Math.min(360, titleW));
        return {
            id,
            width,
            height:
                n.kind === 'zone'
                    ? n.zone?.display
                        ? SYSTEM_BOX_H
                        : 70
                    : HEADER_H + ifaces.length * ROW_H + (ifaces.length ? 8 : 6) + badgeH,
            ports: addExtra(width),
            layoutOptions: { ...column(id), ...fixedPorts },
        };
    };

    const elkEdges: ElkExtendedEdge[] = edges.map((e, i) => ({
        id: e.id,
        sources: [ends[i]?.elkSource ?? e.source],
        targets: [ends[i]?.elkTarget ?? e.target],
        labels:
            view.edgeLabels === false || isLargeGraph(edges)
                ? []
                : [{ id: `${e.id}_l`, text: e.label, width: textWidth(e.label), height: 16 }],
    }));

    // layout hints "after" / "before": invisible edges that only steer the layering
    const isAncestor = (x: string, y: string) => ancestors(tree, y).includes(x);
    const seen = new Set<string>();
    for (const n of tree.values()) {
        const l = (n.element ?? n.zone)?.layout;
        if (!l) continue;
        const pairs = [...l.after.map((o) => [o, n.id] as const), ...l.before.map((o) => [n.id, o] as const)];
        for (const [from, to] of pairs) {
            if (!tree.has(from) || !tree.has(to)) continue;
            const s = representative(tree, view.collapsed, from);
            const t = representative(tree, view.collapsed, to);
            if (s === t || isAncestor(s, t) || isAncestor(t, s) || seen.has(`${s}>${t}`)) continue;
            seen.add(`${s}>${t}`);
            elkEdges.push({ id: `hint:${s}>${t}`, sources: [s], targets: [t] });
        }
    }

    const k = view.spacing === 'compact' ? 0.65 : view.spacing === 'wide' ? 1.5 : 1;
    const sp = (v: number) => String(Math.round(v * k));
    const root = (): ElkNode => ({
        id: ROOT,
        layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': view.direction,
            'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
            'elk.layered.spacing.nodeNodeBetweenLayers': sp(70),
            'elk.spacing.nodeNode': sp(28),
            'elk.layered.spacing.edgeNodeBetweenLayers': sp(20),
            'elk.spacing.edgeEdge': sp(12),
            'elk.spacing.edgeLabel': '4',
            'elk.edgeLabels.placement': 'CENTER',
            'elk.edgeRouting': 'ORTHOGONAL',
            'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
            'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
            'elk.padding': '[top=40,left=40,bottom=40,right=40]',
            ...(isLargeGraph(edges)
                ? {
                      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
                      'elk.layered.considerModelOrder.strategy': 'NONE',
                      'elk.layered.cycleBreaking.strategy': 'GREEDY',
                      'elk.layered.thoroughness': '1',
                  }
                : {}),
        },
        children: nodeOf(tree, ROOT).children.map(toElk),
        edges: elkEdges,
    });
    try {
        return { graph: await engine.layout(root()), freePorts: false };
    } catch {
        // elkjs 0.12.2 fails on some large graphs laid out DOWN or UP when ports are FIXED_POS ("Cannot read properties of
        // null"); without port constraints the same graph lays out, edges then end anywhere on the box's border
        fixedPorts = {};
        return { graph: await engine.layout(root()), freePorts: true };
    }
}

/** Absolute boxes of every laid-out node. */
export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

export function absoluteBoxes(root: ElkNode): Map<string, Box> {
    const out = new Map<string, Box>();
    const walk = (n: ElkNode, ox: number, oy: number) => {
        for (const c of n.children ?? []) {
            const x = ox + (c.x ?? 0);
            const y = oy + (c.y ?? 0);
            out.set(c.id, { x, y, w: c.width ?? 0, h: c.height ?? 0 });
            walk(c, x, y);
        }
    };
    walk(root, 0, 0);
    return out;
}
