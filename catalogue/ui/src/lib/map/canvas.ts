// What MapCanvas draws, whatever the picture: containers with boxes (systems with components on the landscape map and a
// system's context, segments with hosts in the network view, D-25) and arrows between boxes. How each looks (its texts, its
// stripe's colour, whether an arrow goes into higher trust) comes from a `Look` by id, so the canvas knows no model.
import type { Translate } from '@clorat/tarol-design';
import { componentColour, systemColour, type ColourBy } from './colour';
import type { LandscapeGraph, MapComponent, MapPort, MapSystem } from './landscape-graph';

export interface CanvasBox {
    readonly id: string;
    readonly name: string;
    /** Ports on its left edge (the system context). */
    readonly ports?: readonly MapPort[];
}

/** A container inside a container: a subsystem or a system's core (D-69), a box of its own when collapsed. */
export interface CanvasGroup {
    readonly id: string;
    readonly name: string;
    readonly collapsed: boolean;
    /** Its boxes, drawn or not (shown as `+n` when collapsed). */
    readonly total: number;
    readonly components: readonly CanvasBox[];
}

export interface CanvasContainer {
    readonly id: string;
    readonly name: string;
    readonly collapsed: boolean;
    /** Its boxes, drawn or not (shown as `+n` when collapsed). */
    readonly total: number;
    /** Every box drawn in it, in its groups too. */
    readonly components: readonly CanvasBox[];
    /** When set, its boxes are laid out in these groups, each a container of its own. */
    readonly groups?: readonly CanvasGroup[];
}

export interface CanvasArrow {
    readonly id: string;
    readonly source: string;
    readonly target: string;
    /** The target's port it ends at. */
    readonly port?: string;
    /** How many links it stands for (its width). */
    readonly links: readonly unknown[];
}

export interface CanvasGraph {
    readonly systems: readonly CanvasContainer[];
    readonly arrows: readonly CanvasArrow[];
}

/** How the picture's parts look, by id. */
export interface Look {
    /** A container's line under its name, and its stripe's colour (none: no stripe). */
    containerSub(id: string): string;
    containerColour(id: string): string | undefined;
    /** A box's line under its name, and its stripe's colour. */
    boxSub(id: string): string;
    boxColour(id: string): string;
    /** A short tag at a box's top right (a host's exposure in the network view, D-27); none: no tag. */
    readonly boxTag?: (id: string) => string | undefined;
    /** An arrow's tooltip: the links it stands for. */
    arrowTitle(id: string): string;
    /** Whether an arrow goes into higher trust (drawn marked, with a badge; D-25). */
    arrowUp(id: string): boolean;
}

/** The look of the landscape map and a system's context: lifecycle, kind and protection needs (ADR-005 V1, V2). */
export function systemLook(
    graph: LandscapeGraph,
    colourBy: ColourBy,
    t: Translate,
    noted: ReadonlySet<string> = new Set(),
): Look {
    const systems = new Map(graph.systems.map((x) => [x.id, x]));
    const groups = new Map(graph.systems.flatMap((x) => (x.groups ?? []).map((g) => [g.id, g] as const)));
    const components = new Map<string, { c: MapComponent; x: MapSystem }>(
        graph.systems.flatMap((x) => x.components.map((c) => [c.id, { c, x }] as const)),
    );
    const arrows = new Map(graph.arrows.map((a) => [a.id, a]));
    return {
        containerSub: (id) => {
            const g = groups.get(id);
            if (g) return g.collapsed ? t('map.components', { count: g.total }) : '';
            const x = systems.get(id);
            if (!x) return '';
            // a pinned note (D-47) is marked after the state
            const state = noted.has(id)
                ? `${t(`state.SoftwareSystem.${x.state}`)} · 📌 ${t('map.noted')}`
                : t(`state.SoftwareSystem.${x.state}`);
            return x.collapsed || x.components.length === 0
                ? `${state} · ${t('map.components', { count: x.total })}`
                : state;
        },
        containerColour: (id) => {
            const x = systems.get(id);
            return x ? systemColour(colourBy, x) : undefined;
        },
        boxSub: (id) => {
            const m = components.get(id);
            if (m?.c.device)
                return m.c.device.quantity > 1
                    ? `${t(`enum.DeviceType.${m.c.device.type}`)} · ×${String(m.c.device.quantity)}`
                    : t(`enum.DeviceType.${m.c.device.type}`);
            return m?.c.kind ? t(`enum.ComponentKind.${m.c.kind}`) : '';
        },
        boxColour: (id) => {
            const m = components.get(id);
            return m ? componentColour(colourBy, m.c, m.x) : 'none';
        },
        arrowTitle: (id) =>
            (arrows.get(id)?.links ?? [])
                .map((l) => `${l.source} → ${l.target} (${t(`enum.LinkKind.${l.kind}`)})`)
                .join(', '),
        arrowUp: () => false,
        // a pinned note (D-47), and a group of devices' count (D-62)
        boxTag: (id) => {
            const d = components.get(id)?.c.device;
            const count = d && d.quantity > 1 ? `×${String(d.quantity)}` : undefined;
            const pin = noted.has(id) ? '📌' : undefined;
            return pin && count ? `${pin} ${count}` : (pin ?? count);
        },
    };
}

/** The last point of an SVG path (`M… L x,y`): where an arrow ends. */
export function endOf(d: string): { x: number; y: number } | undefined {
    const m = /(-?[\d.]+),(-?[\d.]+)\s*$/.exec(d);
    return m ? { x: Number(m[1]), y: Number(m[2]) } : undefined;
}
