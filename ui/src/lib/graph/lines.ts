// How lines are drawn, as a person sets it per view (D-115): coloured by their kind (the legend's types) or by what they
// belong to (the frame their source sits in: a business area, a technical system, a host), and each kind solid, dashed or
// dotted, so a line's look says what the person wants it to say (no firewall rule dotted, say). Kept in the browser.
import type { Edge, Scene } from './scene';
import { METRO, type Style } from './route';

export type LineStyle = 'auto' | 'solid' | 'dashed' | 'dotted';
export type Shape = 'metro' | 'round' | 'curve';
export interface LineSettings {
    /** Metro: straight runs and 45° bends; round: rounded bends; curve: one smooth curve from pin to pin (D-117). */
    readonly shape: Shape;
    readonly colourBy: 'kind' | 'belongs';
    /** Per kind; `auto` is how the view draws it (dashed where the view says so). */
    readonly styles: Readonly<Record<string, LineStyle>>;
}
export const defaults: LineSettings = { shape: 'metro', colourBy: 'kind', styles: {} };

/** Colours for what lines belong to: far apart in hue and lightness, readable on white. */
export const palette = [
    '#2563eb',
    '#dc2626',
    '#16a34a',
    '#9333ea',
    '#ea580c',
    '#0891b2',
    '#db2777',
    '#65a30d',
    '#7c3aed',
    '#b45309',
    '#0f766e',
    '#be123c',
] as const;

/**
 * What each edge belongs to: its own `belongs`, else the smallest frame its source sits in, else its target's, else the
 * band (a lane, a layer) its source or target sits in; the titles in the order they first appear, each with its colour.
 */
export function belonging(scene: Scene): {
    readonly of: ReadonlyMap<string, string>;
    readonly colours: ReadonlyMap<string, string>;
} {
    const byId = new Map(scene.nodes.map((n) => [n.id, n]));
    // the smallest frame a node sits in; `bands`: also a band across the whole width (a lane, a layer)
    const frameOf = (id: string, bands: boolean): string | undefined => {
        const n = byId.get(id);
        if (!n) return undefined;
        const cx = n.x + n.w / 2,
            cy = n.y + n.h / 2;
        let best: { title: string; area: number } | undefined;
        for (const g of scene.groups) {
            if ((g.band === true && !bands) || g.title === '') continue;
            if (cx < g.x || cx > g.x + g.w || cy < g.y || cy > g.y + g.h) continue;
            const area = g.w * g.h;
            if (!best || area < best.area) best = { title: g.title, area };
        }
        return best?.title;
    };
    const of = new Map<string, string>();
    const colours = new Map<string, string>();
    for (const e of scene.edges) {
        const b =
            e.belongs ??
            frameOf(e.from[0], false) ??
            frameOf(e.to[0], false) ??
            frameOf(e.from[0], true) ??
            frameOf(e.to[0], true);
        if (b === undefined) continue;
        of.set(e.id, b);
        if (!colours.has(b)) colours.set(b, palette[colours.size % palette.length] ?? '#475569');
    }
    return { of, colours };
}

/** The routing style for a shape. */
export const styleOf = (shape: Shape): Style => ({
    bends: shape === 'metro' ? 'diagonal' : shape,
    fan: METRO.fan,
});

/** The dash pattern for an edge of a kind set to `style` (undefined: solid). */
export function dash(style: LineStyle, edge: Pick<Edge, 'dashed'>): string | undefined {
    switch (style) {
        case 'solid':
            return undefined;
        case 'dashed':
            return '7 5';
        case 'dotted':
            return '0.1 6';
        case 'auto':
            return edge.dashed ? '7 5' : undefined;
    }
}

export function load(key: string): LineSettings {
    try {
        const raw = localStorage.getItem(`${key}:lines`);
        if (!raw) return defaults;
        const v = JSON.parse(raw) as Partial<LineSettings>;
        return {
            shape: v.shape === 'round' || v.shape === 'curve' ? v.shape : 'metro',
            colourBy: v.colourBy === 'belongs' ? 'belongs' : 'kind',
            styles: typeof v.styles === 'object' ? { ...v.styles } : {},
        };
    } catch {
        return defaults;
    }
}

export function save(key: string, s: LineSettings): void {
    try {
        localStorage.setItem(`${key}:lines`, JSON.stringify(s));
    } catch {
        // not kept: a private window or blocked storage
    }
}
