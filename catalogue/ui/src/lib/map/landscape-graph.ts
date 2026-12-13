// The landscape map's content (ADR-005 §3 V1): every system a container with its active components inside, a system split
// into subsystems with a box per subsystem and one for its core (D-67, D-69), an arrow per pair of drawn boxes for the
// active links between active components. What is drawn follows the view: systems shown only,
// hidden or collapsed (a collapsed system is one box with its count, its arrows merged), and an isolated box with the
// boxes within n links of it. A system's devices (D-62) are boxes in it like its components, a group one box with its count.
// Pure and deterministic: systems and components by name, arrows by their ends' names.
import type { ComponentKind, DeviceType, EnvironmentKind, LinkKind, ProtectionNeed, SoftwareSystemState } from '../api';
import { deviceItemRows } from '../device-items';
import { componentRows, type Snapshot } from '../landscape';
import { core, splitSystems } from '../subsystems';

/** What a person chose to see. Isolate wins over only, only over hidden. */
export interface MapView {
    /** Systems not drawn. */
    readonly hidden: ReadonlySet<string>;
    /** When not empty: only these systems are drawn. */
    readonly only: ReadonlySet<string>;
    /** Systems drawn as one box. */
    readonly collapsed: ReadonlySet<string>;
    /**
     * A component or system and the components within `hops` links of it (`Infinity`: all it reaches), following links
     * either way, only to what it needs, or only to what needs it (V3, "what breaks if it is down").
     */
    readonly isolate?: { readonly id: string; readonly hops: number; readonly direction?: Direction } | undefined;
    /** When set: only these components and their systems (the impact page's chain, D-46); wins over `isolate`. */
    readonly focus?: ReadonlySet<string> | undefined;
    /** When set: only the systems of this environment (D-34), before everything else. */
    readonly environment?: EnvironmentKind | undefined;
}

/** Which links isolation follows from a box: both ways, to what it needs, to what needs it. */
export type Direction = 'both' | 'needs' | 'neededBy';
export const directions: readonly Direction[] = ['both', 'needs', 'neededBy'];

export const emptyView: MapView = { hidden: new Set(), only: new Set(), collapsed: new Set() };

export interface Needs {
    readonly confidentiality: ProtectionNeed;
    readonly integrity: ProtectionNeed;
    readonly availability: ProtectionNeed;
}

/** An interface a component offers, drawn as a port on its left edge (the system context, V2). */
export interface MapPort {
    readonly id: string;
    readonly name: string;
    /** `HTTPS 443/TCP`. */
    readonly offers: string;
    /** Whether an active link reaches it. */
    readonly used: boolean;
}

export interface MapComponent extends Needs {
    readonly id: string;
    readonly name: string;
    /** A component's kind; `null` for a device. */
    readonly kind: ComponentKind | null;
    /** A device of the system (D-62): its kind and how many it stands for; a group is one box ("×120"). */
    readonly device?: { readonly type: DeviceType; readonly quantity: number };
    readonly system: string;
    /** Its interfaces as ports; absent on the landscape map. */
    readonly ports?: readonly MapPort[];
}

/**
 * A subsystem's box in a split system (D-69), or the system's core: its components inside, or one box with their count when
 * it is collapsed ("Finance +3"); links inside a collapsed one are not drawn.
 */
export interface MapGroup {
    /** The subsystem's id, or {@link coreGroup} of the system. */
    readonly id: string;
    readonly name: string;
    /** The subsystem's id; null for the core. */
    readonly subsystem: string | null;
    readonly system: string;
    /** The components drawn inside it, by name; none when it is collapsed. */
    readonly components: readonly MapComponent[];
    /** Its active components, drawn or not. */
    readonly total: number;
    readonly collapsed: boolean;
}

/** The id of a system's core on the map: a box of its own, collapsed and selected like a subsystem's. */
export const coreGroup = (system: string): string => `core:${system}`;

export interface MapSystem extends Needs {
    readonly id: string;
    readonly name: string;
    readonly state: SoftwareSystemState;
    /** The components drawn inside it, by name; none when it is collapsed. */
    readonly components: readonly MapComponent[];
    /** A split system's subsystems and core with the components drawn in each (D-69); absent when it isn't split. */
    readonly groups?: readonly MapGroup[];
    /** Its active components, drawn or not. */
    readonly total: number;
    readonly collapsed: boolean;
}

/** The links an arrow stands for, as `source → target (kind)` with the components' names. */
export interface MapLink {
    readonly id: string;
    readonly source: string;
    readonly target: string;
    readonly kind: LinkKind;
}

export interface MapArrow {
    /** `<source box>><target box>`. */
    readonly id: string;
    /** A component's id, or a collapsed system's. */
    readonly source: string;
    readonly target: string;
    /** The target's port it ends at (an interface's id); absent on the landscape map. */
    readonly port?: string;
    readonly links: readonly MapLink[];
}

export interface LandscapeGraph {
    readonly systems: readonly MapSystem[];
    readonly arrows: readonly MapArrow[];
}

const byText = (a: string, b: string): number => a.localeCompare(b, 'en');

/**
 * The boxes within `hops` links of `id` (a component, or a system's components): following links either way, from a
 * source to its target (what it needs), or from a target to its sources (what needs it).
 */
export function neighbourhood(
    components: readonly { readonly id: string; readonly system: string; readonly group?: string | undefined }[],
    links: readonly { readonly source: string; readonly target: string }[],
    id: string,
    hops: number,
    direction: Direction = 'both',
): Set<string> {
    const near = new Map<string, string[]>();
    const add = (from: string, to: string): void => {
        near.set(from, [...(near.get(from) ?? []), to]);
    };
    for (const l of links) {
        if (direction !== 'neededBy') add(l.source, l.target);
        if (direction !== 'needs') add(l.target, l.source);
    }
    let frontier = components.filter((c) => c.id === id || c.system === id || c.group === id).map((c) => c.id);
    const seen = new Set(frontier);
    for (let i = 0; i < hops && frontier.length > 0; i++) {
        const next: string[] = [];
        for (const c of frontier)
            for (const n of near.get(c) ?? [])
                if (!seen.has(n)) {
                    seen.add(n);
                    next.push(n);
                }
        frontier = next;
    }
    return seen;
}

/** The map of the landscape for a view. */
export function landscapeGraph(s: Snapshot, view: MapView = emptyView): LandscapeGraph {
    // the active components, and the active devices of a system (D-62): ends of links alike (D-63)
    const rows = [
        ...componentRows(s)
            .filter((c) => c.state === 'Active')
            .map((c) => ({ ...c, device: undefined as MapComponent['device'] })),
        ...deviceItemRows(s, '')
            .filter((d) => d.state === 'Active' && d.systemId !== null)
            .map((d) => ({
                id: d.id,
                name: d.name,
                kind: null,
                systemId: d.systemId ?? '',
                // a device belongs to its system's core until devices join subsystems (D-67)
                subsystemId: null,
                protection: d.protection,
                device: { type: d.kind, quantity: d.quantity },
            })),
    ];
    const active = new Map(rows.map((c) => [c.id, c]));
    const links = s.links.filter((l) => l.state === 'Active' && active.has(l.source) && active.has(l.target));
    const names = new Map(rows.map((c) => [c.id, c.name]));
    // a split system's components by subsystem, the rest in its core (D-67)
    const split = splitSystems(s);
    const subsystemNames = new Map(s.subsystems.map((x) => [x.id, x.name]));
    const groupOf = (c: { readonly subsystemId: string | null; readonly systemId: string }): string | undefined =>
        split.has(c.systemId) ? (c.subsystemId ?? coreGroup(c.systemId)) : undefined;

    const isolated = view.focus
        ? new Set(view.focus)
        : view.isolate
          ? neighbourhood(
                rows.map((c) => ({ id: c.id, system: c.systemId, group: groupOf(c) })),
                links,
                view.isolate.id,
                view.isolate.hops,
                view.isolate.direction,
            )
          : undefined;
    const environmentOf = new Map(s.systems.map((x) => [x.id, x.environment]));
    const systemShown = (id: string): boolean => {
        if (view.environment && environmentOf.get(id) !== view.environment) return false;
        if (isolated) return id === view.isolate?.id || rows.some((c) => c.systemId === id && isolated.has(c.id));
        return view.only.size > 0 ? view.only.has(id) : !view.hidden.has(id);
    };
    const componentShown = (id: string, system: string): boolean => systemShown(system) && (isolated?.has(id) ?? true);

    const systems: MapSystem[] = [...s.systems]
        .filter((x) => systemShown(x.id))
        .sort((a, b) => byText(a.name, b.name))
        .map((x) => {
            const own = rows.filter((c) => c.systemId === x.id);
            const collapsed = view.collapsed.has(x.id);
            const drawn = own
                .filter((c) => componentShown(c.id, x.id))
                .sort((a, b) => byText(a.name, b.name))
                .map((c) => ({
                    id: c.id,
                    name: c.name,
                    kind: c.kind,
                    ...(c.device ? { device: c.device } : {}),
                    system: x.id,
                    confidentiality: c.protection.confidentiality.need,
                    integrity: c.protection.integrity.need,
                    availability: c.protection.availability.need,
                }));
            const system: MapSystem = {
                id: x.id,
                name: x.name,
                state: x.state,
                confidentiality: x.confidentiality,
                integrity: x.integrity,
                availability: x.availability,
                total: own.length,
                collapsed,
                components: collapsed ? [] : drawn,
            };
            if (collapsed || !split.has(x.id)) return system;
            // its subsystems by name, the core last; a part with nothing drawn in it is left out (an empty subsystem, or
            // one isolation doesn't reach)
            const ids = [...new Set(own.map((c) => groupOf(c) ?? coreGroup(x.id)))].sort((a, b) =>
                a === coreGroup(x.id)
                    ? 1
                    : b === coreGroup(x.id)
                      ? -1
                      : byText(subsystemNames.get(a) ?? a, subsystemNames.get(b) ?? b),
            );
            const groups = ids.flatMap((id): MapGroup[] => {
                const members = own.filter((c) => groupOf(c) === id);
                const inside = drawn.filter((c) => members.some((m) => m.id === c.id));
                if (inside.length === 0) return [];
                const folded = view.collapsed.has(id);
                const subsystem = id === coreGroup(x.id) ? null : id;
                return [
                    {
                        id,
                        name: subsystem ? (subsystemNames.get(subsystem) ?? subsystem) : core,
                        subsystem,
                        system: x.id,
                        total: members.length,
                        collapsed: folded,
                        components: folded ? [] : inside,
                    },
                ];
            });
            return { ...system, groups, components: groups.flatMap((g) => g.components) };
        });

    // a link's ends as drawn: the component, its collapsed subsystem or system, or nothing
    const drawnSystems = new Map(systems.map((x) => [x.id, x]));
    const drawnGroups = new Map(systems.flatMap((x) => (x.groups ?? []).map((g) => [g.id, g] as const)));
    const box = (component: string): string | undefined => {
        const c = active.get(component);
        const x = c ? drawnSystems.get(c.systemId) : undefined;
        if (!c || !x) return undefined;
        if (x.collapsed) return isolated && !isolated.has(component) ? undefined : x.id;
        const g = drawnGroups.get(groupOf(c) ?? '');
        if (g?.collapsed) return isolated && !isolated.has(component) ? undefined : g.id;
        return x.components.some((m) => m.id === component) ? component : undefined;
    };
    const arrows = new Map<string, { id: string; source: string; target: string; links: MapLink[] }>();
    for (const l of links) {
        const source = box(l.source);
        const target = box(l.target);
        if (!source || !target || source === target) continue;
        const id = `${source}>${target}`;
        const arrow = arrows.get(id) ?? { id, source, target, links: [] };
        arrow.links.push({
            id: l.id,
            source: names.get(l.source) ?? l.source,
            target: names.get(l.target) ?? l.target,
            kind: l.kind,
        });
        arrows.set(id, arrow);
    }
    const label = (id: string): string =>
        drawnSystems.get(id)?.name ?? drawnGroups.get(id)?.name ?? names.get(id) ?? id;
    return {
        systems,
        arrows: [...arrows.values()]
            .map((a) => ({
                ...a,
                links: a.links.sort((x, y) => byText(`${x.source}>${x.target}`, `${y.source}>${y.target}`)),
            }))
            .sort((a, b) => byText(`${label(a.source)}>${label(a.target)}`, `${label(b.source)}>${label(b.target)}`)),
    };
}
