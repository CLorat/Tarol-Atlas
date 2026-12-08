// A system's connections (D-18): its components with the interfaces they offer, and every active link from or to them,
// attached to the interface it reaches. For the diagram on a system's page and the list under it. Pure and deterministic,
// so the layout is unit-tested: columns left to right are the other systems' components that reach this one, this
// system's components in layers (a caller left of what it calls), then the other systems' components it reaches.
import type { ComponentKind, ComponentState, InterfacesRow, LinkKind } from './api';
import type { Snapshot } from './landscape';

export interface Point {
    readonly id: string;
    readonly name: string;
    /** `HTTPS 443/TCP`. */
    readonly offers: string;
    /** Whether an active link reaches it. */
    readonly used: boolean;
}

export interface Box {
    readonly id: string;
    readonly name: string;
    readonly kind: ComponentKind;
    readonly state: ComponentState;
    readonly systemId: string;
    readonly systemName: string;
    /** Of this system, or another one's. */
    readonly own: boolean;
    /** Its interfaces: all active ones of this system's components, the reached ones of another system's. */
    readonly points: readonly Point[];
    readonly column: number;
    readonly x: number;
    readonly y: number;
    readonly height: number;
}

export interface Wire {
    readonly id: string;
    readonly source: string;
    readonly target: string;
    readonly point: string;
    readonly kind: LinkKind;
    /** From the source's right edge to the point on the target's left edge. */
    readonly from: { readonly x: number; readonly y: number };
    readonly to: { readonly x: number; readonly y: number };
    /**
     * For a line that skips a column: the lane above the boxes it runs in, between the gap after its source's column (`x1`)
     * and the gap before its target's (`x2`), so it doesn't pass behind a box it doesn't reach.
     */
    readonly lane?: { readonly y: number; readonly x1: number; readonly x2: number };
}

/** One connection as the list under the diagram names it. */
export interface Connection {
    readonly link: string;
    readonly kind: LinkKind;
    /** The other end. */
    readonly other: { readonly id: string; readonly label: string; readonly systemId: string; readonly own: boolean };
    /** The interface it attaches to (on the target) and what it offers. */
    readonly point: string;
    readonly offers: string;
}

export interface ComponentConnections {
    readonly id: string;
    readonly name: string;
    readonly points: readonly Point[];
    /** What reaches it, at which of its interfaces. */
    readonly incoming: readonly Connection[];
    /** What it reaches, at which interface. */
    readonly outgoing: readonly Connection[];
}

export interface SystemConnections {
    readonly boxes: readonly Box[];
    readonly wires: readonly Wire[];
    readonly width: number;
    readonly height: number;
    readonly components: readonly ComponentConnections[];
}

/** The diagram's measures, in SVG units. */
export const layout = {
    boxWidth: 184,
    columnGap: 72,
    rowGap: 24,
    header: 44,
    pointRow: 22,
    padding: 16,
    /** The distance between two lanes above the boxes. */
    lane: 10,
} as const;

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');

/** `HTTPS 443/TCP`, `AMQP`. */
export function offers(i: Pick<InterfacesRow, 'protocol' | 'port' | 'transport'>): string {
    if (i.port == null) return i.protocol;
    return `${i.protocol} ${String(i.port)}${i.transport ? `/${i.transport.toUpperCase()}` : ''}`;
}

/** The connections of system `id` in the snapshot. */
export function systemConnections(s: Snapshot, id: string): SystemConnections {
    const components = new Map(s.components.map((c) => [c.id, c]));
    const systems = new Map(s.systems.map((x) => [x.id, x.name]));
    const interfaces = new Map(s.interfaces.map((i) => [i.id, i]));
    const own = s.components.filter((c) => c.system === id);
    const mine = new Set(own.map((c) => c.id));
    // active links between active components, with an end in this system
    const links = s.links.filter(
        (l) =>
            l.state === 'Active' &&
            components.get(l.source)?.state === 'Active' &&
            components.get(l.target)?.state === 'Active' &&
            (mine.has(l.source) || mine.has(l.target)),
    );
    const reached = new Set(links.map((l) => l.interface));
    const point = (i: InterfacesRow): Point => ({ id: i.id, name: i.name, offers: offers(i), used: reached.has(i.id) });
    const pointsOf = (component: string, all: boolean): Point[] =>
        s.interfaces
            .filter((i) => i.component === component && i.state === 'Active' && (all || reached.has(i.id)))
            .sort((a, b) => byText(a.name, b.name))
            .map(point);

    // columns: callers of other systems (0), this system's layers (1 …), the other systems' targets (last)
    const internal = links.filter((l) => mine.has(l.source) && mine.has(l.target));
    const layer = new Map<string, number>();
    const depth = (c: string, seen: Set<string>): number => {
        const known = layer.get(c);
        if (known !== undefined) return known;
        if (seen.has(c)) return 0; // a cycle: break it here
        seen.add(c);
        const callers = internal.filter((l) => l.target === c && l.source !== c).map((l) => l.source);
        const d = callers.length ? Math.max(...callers.map((x) => depth(x, seen) + 1)) : 0;
        seen.delete(c);
        layer.set(c, d);
        return d;
    };
    for (const c of own) depth(c.id, new Set());
    const layers = own.length ? Math.max(...own.map((c) => layer.get(c.id) ?? 0)) + 1 : 1;
    const targets = new Set(links.filter((l) => mine.has(l.source) && !mine.has(l.target)).map((l) => l.target));
    const callers = new Set(
        links.filter((l) => !mine.has(l.source) && mine.has(l.target) && !targets.has(l.source)).map((l) => l.source),
    );
    const placed: { id: string; column: number; own: boolean }[] = [
        ...[...callers].map((c) => ({ id: c, column: 0, own: false })),
        ...own.map((c) => ({ id: c.id, column: 1 + (layer.get(c.id) ?? 0), own: true })),
        ...[...targets].map((c) => ({ id: c, column: layers + 1, own: false })),
    ];
    const label = (c: string): string => {
        const x = components.get(c);
        return x ? `${systems.get(x.system) ?? x.system}/${x.name}` : c;
    };

    // boxes: per column by system and name, stacked; empty columns (no callers) are dropped
    const used = [...new Set(placed.map((p) => p.column))].sort((a, b) => a - b);
    const columnOf = new Map(placed.map((p) => [p.id, used.indexOf(p.column)]));
    // a line that skips a column, or runs back, gets a lane of its own above the boxes
    const skipping = links
        .filter((l) => {
            const from = columnOf.get(l.source);
            const to = columnOf.get(l.target);
            return from !== undefined && to !== undefined && to - from !== 1;
        })
        .sort(
            (a, b) =>
                byText(label(a.source) + label(a.target), label(b.source) + label(b.target)) || byText(a.id, b.id),
        );
    const laneOf = new Map(skipping.map((l, k) => [l.id, layout.padding + k * layout.lane]));
    const top = layout.padding + (skipping.length ? skipping.length * layout.lane : 0);
    const boxes: Box[] = [];
    let height = 0;
    for (const [index, column] of used.entries()) {
        const x = layout.padding + index * (layout.boxWidth + layout.columnGap);
        let y = top;
        const inColumn = placed.filter((p) => p.column === column).sort((a, b) => byText(label(a.id), label(b.id)));
        for (const p of inColumn) {
            const c = components.get(p.id);
            if (!c) continue;
            const points = pointsOf(c.id, p.own);
            const outgoing = links.filter((l) => l.source === c.id).length;
            const rows = Math.max(points.length, Math.ceil(outgoing / 2), 1);
            const h = layout.header + rows * layout.pointRow;
            boxes.push({
                id: c.id,
                name: c.name,
                kind: c.kind,
                state: c.state,
                systemId: c.system,
                systemName: systems.get(c.system) ?? c.system,
                own: p.own,
                points,
                column: index,
                x,
                y,
                height: h,
            });
            y += h + layout.rowGap;
        }
        height = Math.max(height, y - layout.rowGap + layout.padding);
    }
    const boxOf = new Map(boxes.map((b) => [b.id, b]));
    const pointY = (b: Box, p: string): number =>
        b.y +
        layout.header +
        (Math.max(
            0,
            b.points.findIndex((x) => x.id === p),
        ) +
            0.5) *
            layout.pointRow;

    const lane = (link: string, from: Box, to: Box): Pick<Wire, 'lane'> => {
        const y = laneOf.get(link);
        return y === undefined
            ? {}
            : { lane: { y, x1: from.x + layout.boxWidth + layout.columnGap / 2, x2: to.x - layout.columnGap / 2 } };
    };
    // wires: each source spreads its outgoing links over its right edge, in the order of their targets' positions
    const wires: Wire[] = [];
    for (const b of boxes) {
        const out = links
            .flatMap((l) => {
                const t = boxOf.get(l.target);
                return l.source === b.id && t ? [{ l, t, y: pointY(t, l.interface) }] : [];
            })
            .sort((a, c) => a.y - c.y || byText(a.l.id, c.l.id));
        const span = b.height - layout.header;
        for (const [k, { l, t, y }] of out.entries()) {
            wires.push({
                id: l.id,
                source: l.source,
                target: l.target,
                point: l.interface,
                kind: l.kind,
                from: { x: b.x + layout.boxWidth, y: b.y + layout.header + ((k + 0.5) * span) / out.length },
                to: { x: t.x, y },
                ...lane(l.id, b, t),
            });
        }
    }

    const connection = (l: (typeof links)[number], other: string): Connection => {
        const i = interfaces.get(l.interface);
        const o = components.get(other);
        return {
            link: l.id,
            kind: l.kind,
            other: { id: other, label: label(other), systemId: o?.system ?? '', own: mine.has(other) },
            point: i?.name ?? l.interfaceName ?? '',
            offers: i ? offers(i) : '',
        };
    };
    const byOther = (a: Connection, b: Connection): number =>
        byText(`${a.other.label} ${a.point}`, `${b.other.label} ${b.point}`);
    const list = [...own]
        .sort((a, b) => byText(a.name, b.name))
        .map((c) => ({
            id: c.id,
            name: c.name,
            points: pointsOf(c.id, true),
            incoming: links
                .filter((l) => l.target === c.id)
                .map((l) => connection(l, l.source))
                .sort(byOther),
            outgoing: links
                .filter((l) => l.source === c.id)
                .map((l) => connection(l, l.target))
                .sort(byOther),
        }));

    const width = used.length * layout.boxWidth + Math.max(0, used.length - 1) * layout.columnGap + 2 * layout.padding;
    return { boxes, wires, width, height, components: list };
}
