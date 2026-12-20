// Edges routed like an underground map (D-111): straight runs and rounded bends instead of curves, and where several edges
// share the gap between two rows (or two columns) of nodes, each gets its own track, side by side, so they run parallel
// instead of over each other. A view places its nodes; this file only routes the edges between their pins.

import type { Point, Rect, Route, Side } from './scene';

/** An edge to route: its two ends, the sides they face, and where its label sits (0 … 1). */
export interface Wire {
    readonly id: string;
    readonly a: Point;
    readonly sa: Side;
    readonly b: Point;
    readonly sb: Side;
    readonly route?: Route;
    /** For a loop: the line it runs along below both ends. */
    readonly below?: number;
    readonly at?: number;
}

export interface Routed {
    readonly d: string;
    /** Where the label sits. */
    readonly mid: Point;
    /** The area the edge runs through. */
    readonly box: Rect;
    /** The corners, from the source to the target: the edge's straight runs between them. */
    readonly points: readonly Point[];
}

/** How far an edge runs straight out of a pin before it may bend. */
export const STUB = 22;
/** The space between two tracks. */
export const TRACK = 12;
/** The radius of a bend. */
const R = 8;

const dir: Readonly<Record<Side, Point>> = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
const vertical = (s: Side): boolean => s === 'top' || s === 'bottom';
// the transposed picture: x and y swap, so a left or right side becomes top or bottom
const swapSide: Readonly<Record<Side, Side>> = { left: 'top', top: 'left', right: 'bottom', bottom: 'right' };
const flipSide: Readonly<Record<Side, Side>> = { left: 'left', right: 'right', top: 'bottom', bottom: 'top' };
const T = (p: Point): Point => [p[1], p[0]];

/** A wire that runs from a bottom pin down to a top pin, in a picture that may be transposed. */
interface Flow {
    readonly id: string;
    readonly a: Point;
    readonly b: Point;
    readonly transposed: boolean;
    readonly reversed: boolean;
    readonly at: number;
    readonly band: readonly [number, number];
}

/**
 * Routes all edges of a picture at once: each runs out of its pin, along tracks in the gaps between `obstacles` (the nodes
 * and frames), and into the other pin, so no edge meets a pin at an angle and edges that share a gap don't overlap.
 */
export function routeAll(wires: readonly Wire[], obstacles: readonly Rect[] = []): Map<string, Routed> {
    const out = new Map<string, Routed>();
    const flows: Flow[] = [];
    const loops: Wire[] = [];
    for (const w of wires) {
        if (w.route === 'loop') {
            loops.push(w);
            continue;
        }
        const f = asFlow(w, obstacles);
        if (f) flows.push(f);
        else out.set(w.id, finish(other(w), w.at ?? 0.5));
    }
    for (const transposed of [false, true]) {
        for (const channel of channels(flows.filter((f) => f.transposed === transposed))) placeTracks(channel, out);
    }
    placeLoops(loops, out);
    return out;
}

/** A wire between two facing pins far enough apart for a gap between them, put into a picture where it runs downward. */
function asFlow(w: Wire, obstacles: readonly Rect[]): Flow | null {
    if (vertical(w.sa) !== vertical(w.sb)) return null;
    const transposed = !vertical(w.sa);
    let a = transposed ? T(w.a) : w.a,
        b = transposed ? T(w.b) : w.b;
    let sa = transposed ? swapSide[w.sa] : w.sa,
        sb = transposed ? swapSide[w.sb] : w.sb;
    let reversed = false;
    if (sa === 'top' && sb === 'bottom') {
        [a, b, sa, sb, reversed] = [b, a, sb, sa, true];
    }
    if (sa !== 'bottom' || sb !== 'top' || b[1] - a[1] < 2 * STUB) return null;
    // the gap just above the target: from the lowest thing between the two ends to the target's row
    const x0 = Math.min(a[0], b[0]),
        x1 = Math.max(a[0], b[0]);
    let top = a[1];
    for (const o of obstacles) {
        const [ox0, oy0, ox1, oy1] = transposed ? [o[1], o[0], o[3], o[2]] : o;
        if (oy1 <= top || oy1 > b[1] || ox1 < x0 || ox0 > x1) continue;
        if (inside(a, ox0, oy0, ox1, oy1) || inside(b, ox0, oy0, ox1, oy1)) continue;
        top = oy1;
    }
    let lo = top + STUB,
        hi = b[1] - STUB;
    if (hi < lo) lo = hi = (top + b[1]) / 2;
    return { id: w.id, a, b, transposed, reversed, at: w.at ?? 0.5, band: [lo, hi] };
}

const inside = (p: Point, x0: number, y0: number, x1: number, y1: number): boolean =>
    p[0] >= x0 - 0.5 && p[0] <= x1 + 0.5 && p[1] >= y0 - 0.5 && p[1] <= y1 + 0.5;

/** The flows that share a gap: their bands overlap. */
function channels(flows: readonly Flow[]): Flow[][] {
    const sorted = [...flows].sort((p, q) => p.band[1] - q.band[1] || p.band[0] - q.band[0]);
    const result: Flow[][] = [];
    let current: Flow[] = [],
        lo = -Infinity,
        hi = Infinity;
    for (const f of sorted) {
        const nlo = Math.max(lo, f.band[0]),
            nhi = Math.min(hi, f.band[1]);
        if (current.length > 0 && nhi - nlo < TRACK / 2) {
            result.push(current);
            current = [];
            lo = -Infinity;
            hi = Infinity;
        }
        current.push(f);
        lo = Math.max(lo, f.band[0]);
        hi = Math.min(hi, f.band[1]);
    }
    if (current.length > 0) result.push(current);
    return result;
}

/**
 * Gives each flow of a channel a track. Flows going right take the upper tracks, the one starting furthest right first;
 * flows going left below them, the one starting furthest left first: so flows that run side by side don't cross. Flows
 * whose runs don't overlap share a track.
 */
function placeTracks(channel: readonly Flow[], out: Map<string, Routed>): void {
    const lo = Math.max(...channel.map((f) => f.band[0])),
        hi = Math.min(...channel.map((f) => f.band[1]));
    const right = channel.filter((f) => f.b[0] - f.a[0] >= 0.5).sort((p, q) => q.a[0] - p.a[0] || q.b[0] - p.b[0]);
    const left = channel.filter((f) => f.a[0] - f.b[0] >= 0.5).sort((p, q) => p.a[0] - q.a[0] || p.b[0] - q.b[0]);
    const tracks: (readonly [number, number])[][] = [];
    const track = new Map<string, number>();
    for (const f of [...right, ...left]) {
        const run = [Math.min(f.a[0], f.b[0]) - TRACK, Math.max(f.a[0], f.b[0]) + TRACK] as const;
        let k = tracks.findIndex((list) => list.every(([s, e]) => run[1] < s || run[0] > e));
        if (k < 0) {
            k = tracks.length;
            tracks.push([]);
        }
        tracks[k]?.push(run);
        track.set(f.id, k);
    }
    const n = tracks.length;
    const step = n > 1 ? Math.max(3, Math.min(TRACK, (hi - lo) / (n - 1))) : 0;
    const first = (lo + hi) / 2 - (step * (n - 1)) / 2;
    for (const f of channel) {
        const k = track.get(f.id);
        let pts: Point[] =
            k === undefined ? [f.a, f.b] : [f.a, [f.a[0], first + k * step], [f.b[0], first + k * step], f.b];
        if (f.transposed) pts = pts.map(T);
        if (f.reversed) pts.reverse();
        out.set(f.id, finish(pts, f.at));
    }
}

/** Returning edges, run below their ends; several below the same row each get their own track, one under the other. */
function placeLoops(loops: readonly Wire[], out: Map<string, Routed>): void {
    const o = 24;
    const rows = new Map<number, (readonly [number, number])[][]>();
    for (const w of [...loops].sort((p, q) => Math.abs(q.b[0] - q.a[0]) - Math.abs(p.b[0] - p.a[0]))) {
        const sx = w.a[0] + dir[w.sa][0] * o,
            ex = w.b[0] + dir[w.sb][0] * o;
        const base = Math.max(w.below ?? 0, w.a[1] + R, w.b[1] + R);
        const key = Math.round(base / TRACK);
        const tracks = rows.get(key) ?? [];
        rows.set(key, tracks);
        const run = [Math.min(sx, ex) - TRACK, Math.max(sx, ex) + TRACK] as const;
        let k = tracks.findIndex((list) => list.every(([s, e]) => run[1] < s || run[0] > e));
        if (k < 0) {
            k = tracks.length;
            tracks.push([]);
        }
        tracks[k]?.push(run);
        const y = base + k * TRACK;
        out.set(w.id, finish([w.a, [sx, w.a[1]], [sx, y], [ex, y], [ex, w.b[1]], w.b], w.at ?? 0.5));
    }
}

/** Any other pair of pins: straight out of each, then square corners between. */
function other(w: Wire): Point[] {
    // put the source's side at the bottom: transpose if it faces left or right, flip if it faces up
    const transposed = !vertical(w.sa);
    const t = (p: Point): Point => (transposed ? T(p) : p);
    let a = t(w.a),
        b = t(w.b);
    let sb = transposed ? swapSide[w.sb] : w.sb;
    const flipped = (transposed ? swapSide[w.sa] : w.sa) === 'top';
    if (flipped) {
        a = [a[0], -a[1]];
        b = [b[0], -b[1]];
        sb = flipSide[sb];
    }
    const pts = shape(a, b, sb);
    return pts.map((p) => (flipped ? ([p[0], -p[1]] as Point) : p)).map(t);
}

/** From a bottom pin at `a` to a pin at `b` facing `sb`. */
function shape(a: Point, b: Point, sb: Side): Point[] {
    const [ax, ay] = a,
        [bx, by] = b;
    const A: Point = [ax, ay + STUB];
    const B: Point = [bx + dir[sb][0] * STUB, by + dir[sb][1] * STUB];
    switch (sb) {
        case 'top': {
            if (Math.abs(ax - bx) < 0.5 && by > ay) return [a, b];
            if (by - ay >= 2 * STUB) {
                const y = (ay + by) / 2;
                return [a, [ax, y], [bx, y], b];
            }
            // the target is above: round beside both
            const x = Math.abs(ax - bx) > 4 * STUB ? (ax + bx) / 2 : Math.max(ax, bx) + 4 * STUB;
            return [a, A, [x, A[1]], [x, B[1]], B, b];
        }
        case 'bottom': {
            const y = Math.max(A[1], B[1]);
            return [a, [ax, y], [bx, y], b];
        }
        default: {
            // a corner where the source's line meets the target's, if the target faces it
            if (by - ay >= STUB && (ax - bx) * dir[sb][0] >= STUB) return [a, [ax, by], b];
            return [a, A, [B[0], A[1]], B, b];
        }
    }
}

/** The polyline cleaned, drawn with rounded bends, its label's point and its extent. */
function finish(raw: readonly Point[], at: number): Routed {
    const points: Point[] = [];
    for (const p of raw) {
        const last = points.at(-1);
        if (last && Math.abs(last[0] - p[0]) < 0.01 && Math.abs(last[1] - p[1]) < 0.01) continue;
        const prev = points.at(-2);
        // a point on the line of the two before it is no corner
        if (
            prev &&
            last &&
            Math.abs((last[0] - prev[0]) * (p[1] - last[1]) - (last[1] - prev[1]) * (p[0] - last[0])) < 0.01
        )
            points.pop();
        points.push(p);
    }
    return { d: draw(points), mid: along(points, at), box: extent(points), points };
}

const fmt = (v: number): string => String(Math.round(v * 10) / 10);

function draw(p: readonly Point[]): string {
    const first = p[0];
    if (!first) return '';
    let d = `M${fmt(first[0])},${fmt(first[1])}`;
    for (let i = 1; i < p.length - 1; i++) {
        const [x0, y0] = p[i - 1] ?? first,
            [x, y] = p[i] ?? first,
            [x1, y1] = p[i + 1] ?? first;
        const l0 = Math.hypot(x - x0, y - y0),
            l1 = Math.hypot(x1 - x, y1 - y);
        const r = Math.min(R, l0 / 2, l1 / 2);
        const s: Point = [x - ((x - x0) / l0) * r, y - ((y - y0) / l0) * r];
        const e: Point = [x + ((x1 - x) / l1) * r, y + ((y1 - y) / l1) * r];
        d += ` L${fmt(s[0])},${fmt(s[1])} Q${fmt(x)},${fmt(y)} ${fmt(e[0])},${fmt(e[1])}`;
    }
    const last = p.at(-1) ?? first;
    return `${d} L${fmt(last[0])},${fmt(last[1])}`;
}

/** The point at a share of the way along a polyline. */
export function along(p: readonly Point[], at: number): Point {
    const lengths = p.slice(1).map((q, i) => {
        const r = p[i] ?? q;
        return Math.hypot(q[0] - r[0], q[1] - r[1]);
    });
    let left = lengths.reduce((s, l) => s + l, 0) * at;
    for (let i = 0; i < lengths.length; i++) {
        const l = lengths[i] ?? 0,
            s = p[i],
            e = p[i + 1];
        if (!s || !e) break;
        if (left <= l || i === lengths.length - 1) {
            const f = l === 0 ? 0 : Math.min(1, left / l);
            return [s[0] + (e[0] - s[0]) * f, s[1] + (e[1] - s[1]) * f];
        }
        left -= l;
    }
    return p[0] ?? [0, 0];
}

function extent(p: readonly Point[]): Rect {
    const xs = p.map((q) => q[0]),
        ys = p.map((q) => q[1]);
    return [Math.min(...xs) - 40, Math.min(...ys) - 40, Math.max(...xs) + 40, Math.max(...ys) + 40];
}
