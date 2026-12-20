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
    /** For an edge that would run behind the nodes of a row between its ends: from its pin to the corridor beside them. */
    readonly lead: readonly Point[];
}

/**
 * Room a gap lacks for its tracks (D-114): along `axis`, at `at` (inside the gap), `extra` px more would give each track its
 * full space and two tracks' width to spare, like the verge of a motorway. A view's layout doesn't know how many edges will share a gap; spread.ts widens it.
 */
export interface Room {
    readonly axis: 'x' | 'y';
    readonly at: number;
    readonly extra: number;
}

/** How edges look where they bend and where several leave or enter one pin (D-113). */
export interface Style {
    /** `diagonal`: each bend cut at 45°, like an underground map; `round`: a rounded corner. */
    readonly bends: 'diagonal' | 'round';
    /** The space between edges that share a pin, side by side across its pill; 0 keeps them on one line. */
    readonly fan: number;
}

export const METRO: Style = { bends: 'diagonal', fan: 8 };

/** How long a pin's pill is across its side for `n` edges (D-113): a round pin for one, longer for each more. */
export const pillLength = (n: number, size = 10, style: Style = METRO): number => size + Math.max(0, n - 1) * style.fan;

/** How far aside of its way an edge looks for a corridor past the nodes between its ends. */
const WIDE = 400;

/**
 * Routes all edges of a picture at once: each runs out of its pin, along tracks in the gaps between `obstacles` (the nodes
 * and frames), and into the other pin, so no edge meets a pin at an angle and edges that share a gap don't overlap. Edges
 * that share a pin leave it together and fan out to lanes side by side, ordered by where they go, so they don't cross.
 */
export function routeAll(
    wires: readonly Wire[],
    obstacles: readonly Rect[] = [],
    style: Style = METRO,
    room?: Room[],
): Map<string, Routed> {
    const fanned = fan(wires, style.fan);
    const out = new Map<string, Routed>();
    const flows: Flow[] = [];
    const loops: Wire[] = [];
    const lanes = new Map<string, number>();
    // the obstacles as they are and transposed, each sorted by where it ends downward
    const frames = [obstacles, obstacles.map((o): Rect => [o[1], o[0], o[3], o[2]])].map((list) =>
        [...list].sort((p, q) => p[3] - q[3]),
    ) as [Rect[], Rect[]];
    for (const w of fanned) {
        if (w.route === 'loop') {
            loops.push(w);
            continue;
        }
        const f = asFlow(w, frames, lanes);
        if (f) flows.push(f);
        else out.set(w.id, finish(other(w), w.at ?? 0.5));
    }
    for (const transposed of [false, true]) {
        for (const channel of channels(flows.filter((f) => f.transposed === transposed)))
            placeTracks(channel, out, room);
    }
    placeLoops(loops, out, frames[0], room);
    // put each fanned edge back onto its pins, and draw its bends
    for (const wire of fanned) {
        const r = out.get(wire.id);
        if (r) out.set(wire.id, finish(r.points, wire.at ?? 0.5, style.bends));
    }
    return out;
}

/**
 * Edges that share a pin, each on its own lane across it: the pin is drawn as a pill as wide as its lanes (D-113), like an
 * interchange on an underground map, and each edge runs straight into it side by side with the others. Ordered across the
 * pin by where the other end is, so lanes don't cross.
 */
function fan(wires: readonly Wire[], gap: number): Wire[] {
    const key = (p: Point, s: Side): string => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)},${s}`;
    const at = new Map<string, { w: Wire; end: 'a' | 'b' }[]>();
    for (const w of wires) {
        for (const end of ['a', 'b'] as const) {
            const k = end === 'a' ? key(w.a, w.sa) : key(w.b, w.sb);
            at.set(k, [...(at.get(k) ?? []), { w, end }]);
        }
    }
    const offset = new Map<string, number>(); // `${id}:${end}` → lane
    if (gap > 0) {
        for (const list of at.values()) {
            if (list.length < 2) continue;
            const first = list[0];
            if (!first) continue;
            const side = first.end === 'a' ? first.w.sa : first.w.sb;
            const across = vertical(side) ? 0 : 1;
            const other = (x: { w: Wire; end: 'a' | 'b' }): number => (x.end === 'a' ? x.w.b : x.w.a)[across];
            const sorted = [...list].sort((p, q) => other(p) - other(q) || p.w.id.localeCompare(q.w.id));
            sorted.forEach((x, i) => offset.set(`${x.w.id}:${x.end}`, (i - (sorted.length - 1) / 2) * gap));
        }
    }
    const move = (p: Point, s: Side, off: number): Point => (vertical(s) ? [p[0] + off, p[1]] : [p[0], p[1] + off]);
    return wires.map((w) => {
        const a = move(w.a, w.sa, offset.get(`${w.id}:a`) ?? 0);
        const b = move(w.b, w.sb, offset.get(`${w.id}:b`) ?? 0);
        return { ...w, a, b };
    });
}

/**
 * A wire between two facing pins far enough apart for a gap between them, put into a picture where it runs downward. If
 * the line straight down from its source would run behind a node or frame in a row between its ends, it turns aside first,
 * just below its source, to the nearest free corridor between them (D-113), and goes down there.
 */
function asFlow(w: Wire, frames: readonly [Rect[], Rect[]], lanes: Map<string, number>): Flow | null {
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
    // the obstacles between the two rows, in this picture, leaving out those the ends sit on or in
    const between: Rect[] = [];
    const list = frames[transposed ? 1 : 0];
    // the first that ends below the source (sorted by where they end)
    let lo = 0,
        hi = list.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((list[mid]?.[3] ?? 0) <= a[1]) lo = mid + 1;
        else hi = mid;
    }
    for (let i = lo; i < list.length; i++) {
        const r = list[i];
        // only near the edge's way: a corridor further than WIDE aside isn't worth the detour
        if (!r || r[1] >= b[1] || r[2] < Math.min(a[0], b[0]) - WIDE || r[0] > Math.max(a[0], b[0]) + WIDE) continue;
        if (inside(a, r[0], r[1], r[2], r[3]) || inside(b, r[0], r[1], r[2], r[3])) continue;
        between.push(r);
    }
    const blocks = (x: number, y0: number, y1: number): boolean =>
        between.some((r) => x > r[0] && x < r[2] && r[3] > y0 && r[1] < y1);
    let lead: Point[] = [];
    if (blocks(a[0], a[1] + STUB, b[1] - STUB)) {
        const y0 = a[1] + STUB,
            y1 = b[1] - STUB;
        // beside the nodes in the way, nearest first; if a node stands there too, beside that one, a few steps out
        const cost = (x: number): number => Math.abs(x - a[0]) + Math.abs(x - b[0]);
        const inWay = (x: number, pad: number): Rect[] =>
            between.filter((r) => x > r[0] - pad && x < r[2] + pad && r[3] > y0 && r[1] < y1);
        const tried = new Set<number>();
        let next = [b[0], ...inWay(a[0], 0).flatMap((r) => [r[0] - 2 * TRACK, r[2] + 2 * TRACK])];
        let cx: number | undefined;
        for (let step = 0; step < 6 && cx === undefined && next.length > 0; step++) {
            const wider: number[] = [];
            for (const x of next.filter((v) => !tried.has(v)).sort((p, q) => cost(p) - cost(q))) {
                tried.add(x);
                const stand = inWay(x, TRACK);
                if (stand.length === 0) {
                    cx = x;
                    break;
                }
                wider.push(...stand.flatMap((r) => [r[0] - 2 * TRACK, r[2] + 2 * TRACK]));
            }
            next = wider;
        }
        if (cx !== undefined) {
            // each corridor and each turn below a row is a lane: edges that share one run side by side
            const ck = `c${Math.round(cx)}`,
                tk = `t${Math.round(a[1])}`;
            const ci = lanes.get(ck) ?? 0,
                ti = lanes.get(tk) ?? 0;
            lanes.set(ck, ci + 1);
            lanes.set(tk, ti + 1);
            cx += (cx >= a[0] ? 1 : -1) * ci * TRACK;
            const turn = a[1] + STUB / 2 + ti * TRACK;
            lead = [a, [a[0], turn]];
            a = [cx, turn];
        }
    }
    // the gap just above the target: from the lowest thing between the two ends to the target's row
    const x0 = Math.min(a[0], b[0]),
        x1 = Math.max(a[0], b[0]);
    let top = a[1];
    for (const [ox0, , ox1, oy1] of between) {
        if (oy1 <= top || oy1 > b[1] || ox1 < x0 || ox0 > x1) continue;
        top = oy1;
    }
    let bandLo = top + STUB,
        bandHi = b[1] - STUB;
    if (bandHi < bandLo) bandLo = bandHi = (top + b[1]) / 2;
    return { id: w.id, a, b, transposed, reversed, at: w.at ?? 0.5, band: [bandLo, bandHi], lead };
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
function placeTracks(channel: readonly Flow[], out: Map<string, Routed>, room?: Room[]): void {
    const lo = Math.max(...channel.map((f) => f.band[0])),
        hi = Math.min(...channel.map((f) => f.band[1]));
    const right = channel.filter((f) => f.b[0] - f.a[0] >= 0.5).sort((p, q) => q.a[0] - p.a[0] || q.b[0] - p.b[0]);
    const left = channel.filter((f) => f.a[0] - f.b[0] >= 0.5).sort((p, q) => p.a[0] - q.a[0] || p.b[0] - q.b[0]);
    // that order from top to bottom kept (D-116): each on the first track below every flow before it whose run it shares,
    // so flows whose runs don't meet share a track without one slipping above another it would then cross
    const order = [...right, ...left];
    const run = (f: Flow): readonly [number, number] => [
        Math.min(f.a[0], f.b[0]) - TRACK,
        Math.max(f.a[0], f.b[0]) + TRACK,
    ];
    const track = new Map<string, number>();
    let n = 0;
    order.forEach((f, i) => {
        const [s0, e0] = run(f);
        let k = 0;
        for (const g of order.slice(0, i)) {
            const [s1, e1] = run(g);
            if (s0 <= e1 && s1 <= e0) k = Math.max(k, (track.get(g.id) ?? 0) + 1);
        }
        track.set(f.id, k);
        n = Math.max(n, k + 1);
    });
    const extra = (n + 2) * TRACK - (hi - lo);
    if (room && n > 1 && extra > 0) {
        const at = (lo + hi) / 2;
        room.push({ axis: channel[0]?.transposed ? 'x' : 'y', at, extra });
    }
    const step = n > 1 ? Math.max(3, Math.min(TRACK, (hi - lo) / (n - 1))) : 0;
    const first = (lo + hi) / 2 - (step * (n - 1)) / 2;
    for (const f of channel) {
        const k = track.get(f.id);
        let pts: Point[] = [
            ...f.lead,
            ...(k === undefined
                ? [f.a, f.b]
                : [f.a, [f.a[0], first + k * step] as Point, [f.b[0], first + k * step] as Point, f.b]),
        ];
        if (f.transposed) pts = pts.map(T);
        if (f.reversed) pts.reverse();
        out.set(f.id, finish(pts, f.at));
    }
}

/** Returning edges, run below their ends; several below the same row each get their own track, one under the other. */
function placeLoops(loops: readonly Wire[], out: Map<string, Routed>, obstacles: readonly Rect[], room?: Room[]): void {
    const o = 24;
    const rows = new Map<number, { base: number; x0: number; x1: number; tracks: (readonly [number, number])[][] }>();
    for (const w of [...loops].sort((p, q) => Math.abs(q.b[0] - q.a[0]) - Math.abs(p.b[0] - p.a[0]))) {
        const sx = w.a[0] + dir[w.sa][0] * o,
            ex = w.b[0] + dir[w.sb][0] * o;
        const base = Math.max(w.below ?? 0, w.a[1] + R, w.b[1] + R);
        const key = Math.round(base / TRACK);
        const row = rows.get(key) ?? { base, x0: Infinity, x1: -Infinity, tracks: [] };
        rows.set(key, row);
        const run = [Math.min(sx, ex) - TRACK, Math.max(sx, ex) + TRACK] as const;
        row.x0 = Math.min(row.x0, run[0]);
        row.x1 = Math.max(row.x1, run[1]);
        let k = row.tracks.findIndex((list) => list.every(([s, e]) => run[1] < s || run[0] > e));
        if (k < 0) {
            k = row.tracks.length;
            row.tracks.push([]);
        }
        row.tracks[k]?.push(run);
        const y = base + k * TRACK;
        out.set(w.id, finish([w.a, [sx, w.a[1]], [sx, y], [ex, y], [ex, w.b[1]], w.b], w.at ?? 0.5));
    }
    if (!room) return;
    // the room below a row of returning edges: down to the first thing under them
    for (const row of rows.values()) {
        let free = Infinity;
        for (const r of obstacles) {
            if (r[1] > row.base && r[0] < row.x1 && r[2] > row.x0) free = Math.min(free, r[1] - row.base);
        }
        const extra = (row.tracks.length + 2) * TRACK - free;
        if (extra > 0 && free < Infinity) room.push({ axis: 'y', at: row.base, extra });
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

/** The polyline cleaned, drawn with its bends, its label's point and its extent. */
function finish(raw: readonly Point[], at: number, bends: Style['bends'] = 'round'): Routed {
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
    return { d: draw(points, bends), mid: along(points, at), box: extent(points), points };
}

const fmt = (v: number): string => String(Math.round(v * 10) / 10);

/** The bend's size: the radius of a round one, how far a diagonal one cuts back along each run. */
const CUT = 14;

function draw(p: readonly Point[], bends: Style['bends']): string {
    const first = p[0];
    if (!first) return '';
    let d = `M${fmt(first[0])},${fmt(first[1])}`;
    for (let i = 1; i < p.length - 1; i++) {
        const [x0, y0] = p[i - 1] ?? first,
            [x, y] = p[i] ?? first,
            [x1, y1] = p[i + 1] ?? first;
        const l0 = Math.hypot(x - x0, y - y0),
            l1 = Math.hypot(x1 - x, y1 - y);
        const r = Math.min(bends === 'diagonal' ? CUT : R, l0 / 2, l1 / 2);
        const s: Point = [x - ((x - x0) / l0) * r, y - ((y - y0) / l0) * r];
        const e: Point = [x + ((x1 - x) / l1) * r, y + ((y1 - y) / l1) * r];
        d +=
            bends === 'diagonal'
                ? ` L${fmt(s[0])},${fmt(s[1])} L${fmt(e[0])},${fmt(e[1])}`
                : ` L${fmt(s[0])},${fmt(s[1])} Q${fmt(x)},${fmt(y)} ${fmt(e[0])},${fmt(e[1])}`;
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
