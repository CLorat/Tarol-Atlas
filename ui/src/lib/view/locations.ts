// The locations view: hardware by where it stands (site › building › floor › room › rack), built from the network view
// in the browser, like the server builds the systems view: the locations become the boxes (zones with `display`), each
// element with a location goes into the deepest shown level above it, and what runs on it stays inside it.
import type { Analysis, Element, ElementKind, Location, LocationLevel, Zone } from '../model/types';

export const LEVELS: readonly LocationLevel[] = ['site', 'building', 'floor', 'room', 'rack'];

export const LEVEL_LABEL: Record<LocationLevel, string> = {
    site: 'Site',
    building: 'Building',
    floor: 'Floor',
    room: 'Room',
    rack: 'Rack',
};

const LEVEL_COLOR: Record<LocationLevel, string> = {
    site: '#0f766e',
    building: '#6d28d9',
    floor: '#1d4ed8',
    room: '#b45309',
    rack: '#475569',
};

const LEVEL_ICON: Record<LocationLevel, string> = {
    site: 'map-pin',
    building: 'building',
    floor: 'layers',
    room: 'door-open',
    rack: 'server',
};

/** The group for hardware without a location. */
export const UNPLACED = '__unplaced__';

/** Kinds that stand somewhere: without a location they go into the "without location" box. */
export const PHYSICAL_KINDS: ReadonlySet<ElementKind> = new Set<ElementKind>([
    'host',
    'firewall',
    'router',
    'switch',
    'storage',
    'printer',
    'scanner',
    'device',
    'camera',
    'plc',
    'sensor',
    'access-point',
]);

const rank = (l: LocationLevel) => LEVELS.indexOf(l);

/** The locations an element stands in, outermost first: its own, else that of what it runs on. */
export function locationPath(a: Analysis, elementId: string): Location[] {
    const els = new Map(a.landscape.elements.map((e) => [e.id, e]));
    const locs = new Map((a.landscape.locations ?? []).map((l) => [l.id, l]));
    let e = els.get(elementId);
    for (let n = 0; e && !e.location && e.parent && n < 64; n++) e = els.get(e.parent);
    const out: Location[] = [];
    let l = e?.location ? locs.get(e.location) : undefined;
    for (let n = 0; l && n < 64; n++) {
        out.unshift(l);
        l = l.parent ? locs.get(l.parent) : undefined;
    }
    return out;
}

/**
 * The network analysis rearranged by location, down to `depth`: locations deeper than that are left out and their
 * hardware moves up into the nearest shown level; a location with no hardware is left out. Elements that have no location and do not run on something that has
 * one are left out, unless they are physical (then they go into "Without location"). Connections stay; the diagram
 * rolls up those of collapsed boxes as everywhere else.
 */
export function locationView(a: Analysis, depth: LocationLevel): Analysis {
    const locs = a.landscape.locations ?? [];
    const byId = new Map(locs.map((l) => [l.id, l]));
    const shown = (l: Location) => rank(l.level) <= rank(depth);
    /** The nearest shown location at or above `id`. */
    const shownAt = (id: string | undefined): string | undefined => {
        let l = id ? byId.get(id) : undefined;
        for (let n = 0; l && !shown(l) && n < 64; n++) l = l.parent ? byId.get(l.parent) : undefined;
        return l?.id;
    };
    const zones: Zone[] = locs.filter(shown).map((l): Zone => {
        const parent = l.parent ? shownAt(l.parent) : undefined;
        return {
            id: l.id,
            name: l.name,
            trust: 'medium',
            icon: l.icon ?? LEVEL_ICON[l.level],
            cidrs: [],
            ...(parent ? { parent } : {}),
            microsegmented: false,
            display: {
                color: LEVEL_COLOR[l.level],
                subtitle: [LEVEL_LABEL[l.level], l.address].filter(Boolean).join(' · '),
                systems: [],
                location: l,
            },
            ...(l.description ? { description: l.description } : {}),
            meta: l.meta ?? {},
            source: l.source,
        };
    });

    const els = new Map(a.landscape.elements.map((e) => [e.id, e]));
    /** The shown location of an element: its own, else that of what it runs on. */
    const placeOf = (e: Element): string | undefined => {
        let x: Element | undefined = e;
        for (let n = 0; x && n < 64; n++) {
            if (x.location) return shownAt(x.location);
            x = x.parent ? els.get(x.parent) : undefined;
        }
        return undefined;
    };
    const elements: Element[] = [];
    let unplaced = false;
    for (const e of a.landscape.elements) {
        const place = placeOf(e);
        if (place) elements.push({ ...e, zone: place });
        else if (PHYSICAL_KINDS.has(e.kind)) {
            elements.push({ ...e, zone: UNPLACED });
            unplaced = true;
        }
    }
    // things running on unplaced hardware stay with it
    const kept = new Set(elements.map((e) => e.id));
    for (const e of a.landscape.elements) {
        if (kept.has(e.id) || !e.parent) continue;
        let p = els.get(e.parent);
        for (let n = 0; p && !kept.has(p.id) && p.parent && n < 64; n++) p = els.get(p.parent);
        if (p && kept.has(p.id) && elements.find((x) => x.id === p.id)?.zone === UNPLACED)
            elements.push({ ...e, zone: UNPLACED });
    }
    if (unplaced)
        zones.push({
            id: UNPLACED,
            name: 'Without location',
            trust: 'medium',
            icon: 'circle-help',
            cidrs: [],
            microsegmented: false,
            display: { color: '#94a3b8', subtitle: 'hardware with no location', systems: [] },
            meta: {},
            source: { file: '' },
        });
    // a location with no hardware in it (nor in the locations inside it) is left out
    const used = new Set(elements.map((e) => e.zone).filter((z): z is string => !!z));
    const zoneById = new Map(zones.map((z) => [z.id, z]));
    for (const id of [...used]) {
        let z = zoneById.get(id);
        for (let n = 0; z?.parent && n < 64; n++) {
            used.add(z.parent);
            z = zoneById.get(z.parent);
        }
    }
    const order = new Map(a.landscape.elements.map((e, i) => [e.id, i]));
    elements.sort((x, y) => (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0));
    return { ...a, landscape: { ...a.landscape, zones: zones.filter((z) => used.has(z.id)), elements } };
}

/** By default the hardware is shown and what runs on it is folded in. */
export function locationCollapsed(view: Analysis): Set<string> {
    const parents = new Set(view.landscape.elements.map((e) => e.parent).filter((p): p is string => !!p));
    return new Set(view.landscape.elements.filter((e) => parents.has(e.id)).map((e) => e.id));
}
