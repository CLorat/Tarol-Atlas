// The graph views' drawing model (D-103): a node with typed pins, an edge from pin to pin with its details, a group. A view
// places its nodes itself (each view is laid out for its own graph, graph-views.md §1); this file only knows where a pin
// is once a node is placed, how an edge runs between two pins, and what a picked item reaches.

export type Side = 'left' | 'right' | 'top' | 'bottom';

/** A connection point of a node: an input, an output or a named port, on the side it faces. */
export interface Pin {
    readonly id: string;
    readonly label: string;
    readonly side: Side;
    /** Distance from the node's top (left, right) or left edge (top, bottom), in px. */
    readonly at: number;
    /** What runs through it; the canvas colours it (`--graph-<type>`). */
    readonly type: string;
    /** Drawn hollow: a pin for what is not detailed (a handover without a flow). */
    readonly hollow?: boolean;
}

export interface Link {
    readonly label: string;
    readonly href: string;
}

/** What the details card shows for a picked node or edge. */
export interface Details {
    readonly kind: string;
    readonly title: string;
    readonly rows: readonly (readonly [string, string])[];
    readonly links: readonly Link[];
}

export interface Node {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly kind: string;
    readonly title: string;
    readonly sub?: string;
    readonly lines?: readonly string[];
    readonly href: string | null;
    readonly pins: readonly Pin[];
    /** The card's look: a full card, a small chip (an outside party), the process in focus, or a device's faceplate. */
    readonly shape?: 'card' | 'chip' | 'focus' | 'faceplate';
    /** Room above the name, in px: for the labels of pins on the top edge. */
    readonly padTop?: number;
    readonly tone: string;
    readonly details?: Details;
}

export type Route = 'curve' | 'loop';

export interface Edge {
    readonly id: string;
    readonly from: readonly [string, string];
    readonly to: readonly [string, string];
    /** What it is; the canvas colours it, and the legend can hide a type. */
    readonly type: string;
    readonly label?: string;
    readonly dashed?: boolean;
    /** `loop`: a returning edge, run below both ends. */
    readonly route?: Route;
    /** Where along the edge its label sits, 0 … 1 (default the middle); near one end, labels of edges side by side don't meet. */
    readonly labelAt?: number;
    /** Drawn only while a pick lights it up: for the many edges of one node that would clutter the picture. */
    readonly quiet?: boolean;
    /** A line for the list: what is handed over, carried or connected. */
    readonly summary: string;
    readonly details?: Details;
}

export interface Group {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly title: string;
    readonly sub?: string;
    readonly tone: string;
    /** A band across the whole width (a swimlane) rather than a framed box. */
    readonly band?: boolean;
    /** It can be collapsed to one line; `collapsed` says whether it is. */
    readonly collapsible?: boolean;
    readonly collapsed?: boolean;
}

export interface LegendEntry {
    readonly type: string;
    readonly label: string;
    readonly dashed?: boolean;
}

export interface Scene {
    readonly nodes: readonly Node[];
    readonly edges: readonly Edge[];
    readonly groups: readonly Group[];
    readonly legend: readonly LegendEntry[];
}

export type Point = readonly [number, number];

const direction: Readonly<Record<Side, Point>> = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };

/** Where a pin of a placed node is. */
export function pinPoint(n: Node, p: Pin, dx = 0, dy = 0): Point {
    const x = n.x + dx,
        y = n.y + dy;
    switch (p.side) {
        case 'left':
            return [x, y + p.at];
        case 'right':
            return [x + n.w, y + p.at];
        case 'top':
            return [x + p.at, y];
        case 'bottom':
            return [x + p.at, y + n.h];
    }
}

/** An edge's path and the point its label sits on. */
export interface Path {
    readonly d: string;
    readonly mid: Point;
}

/**
 * The path between two pins. A curve leaves and enters each pin straight out of its side, so an edge never meets a pin at
 * an angle (D-103: "the ports and edges need to align better"); two pins on one line give a straight line. A loop runs out
 * of the source, down to `below`, back and up into the target: a returning edge that would otherwise cross the nodes.
 */
export function path(a: Point, sa: Side, b: Point, sb: Side, route: Route = 'curve', below = 0, at = 0.5): Path {
    const [x1, y1] = a,
        [x2, y2] = b;
    if (route === 'loop') {
        const o = 24,
            r = 10;
        const sx = x1 + direction[sa][0] * o,
            ex = x2 + direction[sb][0] * o,
            y = Math.max(below, y1 + r, y2 + r);
        return {
            d: `M${x1},${y1} H${sx - r} Q${sx},${y1} ${sx},${y1 + r} V${y - r} Q${sx},${y} ${sx - r},${y} H${ex + r} Q${ex},${y} ${ex},${y - r} V${y2 + r} Q${ex},${y2} ${ex + r},${y2} H${x2}`,
            mid: [(sx + ex) / 2, y],
        };
    }
    if (Math.abs(y1 - y2) < 0.5 && direction[sa][1] === 0 && direction[sb][1] === 0) {
        return { d: `M${x1},${y1} H${x2}`, mid: [x1 + (x2 - x1) * at, y1] };
    }
    if (Math.abs(x1 - x2) < 0.5 && direction[sa][0] === 0 && direction[sb][0] === 0) {
        return { d: `M${x1},${y1} V${y2}`, mid: [x1, y1 + (y2 - y1) * at] };
    }
    const k = Math.max(40, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 3);
    const c1: Point = [x1 + direction[sa][0] * k, y1 + direction[sa][1] * k];
    const c2: Point = [x2 + direction[sb][0] * k, y2 + direction[sb][1] * k];
    const t = at,
        u = 1 - at;
    const mid: Point = [
        u ** 3 * x1 + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * x2,
        u ** 3 * y1 + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * y2,
    ];
    return { d: `M${x1},${y1} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${x2},${y2}`, mid };
}

export type Reach = 'chain' | 'neighbours';

/** What a picked item lights up: itself, and along the edges what it depends on and what depends on it (D-103). */
export interface Lit {
    readonly nodes: ReadonlySet<string>;
    readonly edges: ReadonlySet<string>;
}

/**
 * The items lit when `picked` (a node's or an edge's id) is picked. `chain` follows the edges both ways as far as they go,
 * upstream from the picked node and downstream from it, never sideways (a sibling of the picked node stays grey);
 * `neighbours` only one step. An edge lights its two ends and what they reach.
 */
export function reach(scene: Scene, picked: string, how: Reach = 'chain'): Lit {
    const nodes = new Set<string>(),
        edges = new Set<string>();
    const edge = scene.edges.find((e) => e.id === picked);
    const starts = edge ? [edge.from[0], edge.to[0]] : scene.nodes.some((n) => n.id === picked) ? [picked] : [];
    if (starts.length === 0) return { nodes, edges };
    if (edge) edges.add(edge.id);
    for (const s of starts) nodes.add(s);
    const walk = (forward: boolean): void => {
        const seen = new Set<string>(edge ? [forward ? edge.to[0] : edge.from[0]] : starts);
        let front = [...seen];
        for (let step = 0; front.length > 0 && (how === 'chain' || step < 1); step++) {
            const next: string[] = [];
            for (const e of scene.edges) {
                const [here, there] = forward ? [e.from[0], e.to[0]] : [e.to[0], e.from[0]];
                if (!front.includes(here)) continue;
                edges.add(e.id);
                nodes.add(there);
                if (!seen.has(there)) {
                    seen.add(there);
                    next.push(there);
                }
            }
            front = next;
        }
    };
    walk(true);
    walk(false);
    return { nodes, edges };
}

/** The scene's extent: [x0, y0, x1, y1]. */
export function bounds(scene: Scene): readonly [number, number, number, number] {
    let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
    for (const r of [...scene.nodes, ...scene.groups]) {
        x0 = Math.min(x0, r.x);
        y0 = Math.min(y0, r.y);
        x1 = Math.max(x1, r.x + r.w);
        y1 = Math.max(y1, r.y + r.h);
    }
    return x0 === Infinity ? [0, 0, 1, 1] : [x0, y0, x1, y1];
}

/** The node nearest to `from` in a direction (arrow-key navigation), or null. */
export function nearest(nodes: readonly Node[], from: Node, side: Side): Node | null {
    const [dx, dy] = direction[side];
    const cx = from.x + from.w / 2,
        cy = from.y + from.h / 2;
    let best: Node | null = null,
        score = Infinity;
    for (const n of nodes) {
        if (n.id === from.id) continue;
        const vx = n.x + n.w / 2 - cx,
            vy = n.y + n.h / 2 - cy;
        const ahead = vx * dx + vy * dy;
        if (ahead <= 0) continue;
        const aside = Math.abs(vx * dy - vy * dx);
        const s = ahead + 2 * aside;
        if (s < score) {
            score = s;
            best = n;
        }
    }
    return best;
}

/** A part of the world: [x0, y0, x1, y1]. */
export type Rect = readonly [number, number, number, number];

/**
 * What is drawn (D-110): the visible part of the world for a viewport (`tx`, `ty`, zoom `k`, size `vw` × `vh`) and a margin
 * around it, snapped outward to a grid of `cell`, so panning a little gives the same window and redraws nothing.
 */
export function drawWindow(tx: number, ty: number, k: number, vw: number, vh: number, cell = 400): Rect {
    const m = Math.max(300, 500 / k);
    const snap = (v: number, f: (x: number) => number): number => f(v / cell) * cell;
    return [
        snap(-tx / k - m, Math.floor),
        snap(-ty / k - m, Math.floor),
        snap((vw - tx) / k + m, Math.ceil),
        snap((vh - ty) / k + m, Math.ceil),
    ];
}

/** Whether a rectangle meets the window. */
export const meets = (r: Rect, view: Rect): boolean =>
    r[2] >= view[0] && r[0] <= view[2] && r[3] >= view[1] && r[1] <= view[3];
