import { describe, expect, it } from 'vitest';
import { along, METRO, pillLength, routeAll, STUB, TRACK, type Style, type Wire } from './route';
import type { Point } from './scene';

const ROUND: Style = { bends: 'round', fan: 0 };
const down = (id: string, a: Point, b: Point): Wire => ({ id, a, sa: 'bottom', b, sb: 'top' });
const pts = (m: Map<string, { points: readonly Point[] }>, id: string): readonly Point[] => m.get(id)?.points ?? [];

/** Whether every run between two corners is horizontal or vertical. */
const square = (p: readonly Point[]): boolean =>
    p.slice(1).every((q, i) => {
        const r = p[i] ?? q;
        return Math.abs(q[0] - r[0]) < 0.01 || Math.abs(q[1] - r[1]) < 0.01;
    });

describe('edges routed like an underground map (D-111)', () => {
    it('is a straight line between two pins on one line', () => {
        const m = routeAll([
            { id: 'h', a: [0, 50], sa: 'right', b: [200, 50], sb: 'left' },
            down('v', [10, 0], [10, 200]),
        ]);
        expect(pts(m, 'h')).toEqual([
            [0, 50],
            [200, 50],
        ]);
        expect(m.get('h')?.d).toBe('M0,50 L200,50');
        expect(pts(m, 'v')).toHaveLength(2);
    });

    it('leaves and enters each pin straight out of its side, with square corners between', () => {
        const m = routeAll([down('e', [0, 0], [300, 200])]);
        const p = pts(m, 'e');
        expect(p[0]).toEqual([0, 0]);
        expect(p.at(-1)).toEqual([300, 200]);
        expect(p[1]?.[0]).toBe(0); // straight down out of the bottom pin
        expect(p.at(-2)?.[0]).toBe(300); // straight down into the top pin
        expect(square(p)).toBe(true);
        expect(routeAll([down('e', [0, 0], [300, 200])], [], ROUND).get('e')?.d).toContain('L0,92 Q0,100 8,100');
    });

    it('gives edges that share a gap their own tracks, side by side, and keeps edges running alongside from crossing', () => {
        const m = routeAll([
            down('a', [0, 0], [400, 200]),
            down('b', [20, 0], [420, 200]),
            down('c', [40, 0], [440, 200]),
        ]);
        const y = (id: string): number => pts(m, id)[1]?.[1] ?? NaN;
        // three different tracks …
        expect(new Set([y('a'), y('b'), y('c')]).size).toBe(3);
        // … the one starting furthest right on the top one, so none crosses another's drop
        expect(y('c')).toBeLessThan(y('b'));
        expect(y('b')).toBeLessThan(y('a'));
        expect(Math.abs(y('a') - y('b'))).toBeGreaterThanOrEqual(3);
    });

    it('lets edges whose runs do not overlap share a track', () => {
        const m = routeAll([down('a', [0, 0], [100, 200]), down('b', [500, 0], [600, 200])]);
        expect(pts(m, 'a')[1]?.[1]).toBe(pts(m, 'b')[1]?.[1]);
    });

    it('runs the tracks in the gap just above the target, clear of the nodes between', () => {
        // a node in the row between source and target, spanning the edge's run
        // a node in the row between, beside the edge's way down
        const m = routeAll([down('e', [0, 0], [300, 400])], [[100, 100, 400, 250]]);
        const y = pts(m, 'e')[1]?.[1] ?? NaN;
        expect(y).toBeGreaterThanOrEqual(250 + STUB);
        expect(y).toBeLessThanOrEqual(400 - STUB);
    });

    it('routes left to right between columns the same way, transposed', () => {
        const m = routeAll([
            { id: 'a', a: [0, 0], sa: 'right', b: [200, 300], sb: 'left' },
            { id: 'b', a: [0, 20], sa: 'right', b: [200, 320], sb: 'left' },
        ]);
        const x = (id: string): number => pts(m, id)[1]?.[0] ?? NaN;
        expect(x('a')).not.toBe(x('b'));
        expect(square(pts(m, 'a'))).toBe(true);
        expect(pts(m, 'a')[1]?.[1]).toBe(0);
    });

    it('keeps the direction of an edge whose source is below its target', () => {
        const m = routeAll([{ id: 'up', a: [300, 200], sa: 'top', b: [0, 0], sb: 'bottom' }]);
        expect(pts(m, 'up')[0]).toEqual([300, 200]);
        expect(pts(m, 'up').at(-1)).toEqual([0, 0]);
    });

    it('runs returning edges below their row, each on its own track', () => {
        const loop = (id: string, ax: number, bx: number): Wire => ({
            id,
            a: [ax, 50],
            sa: 'right',
            b: [bx, 60],
            sb: 'left',
            route: 'loop',
            below: 120,
        });
        const m = routeAll([loop('a', 400, 0), loop('b', 420, 20)]);
        const bottom = (id: string): number => Math.max(...pts(m, id).map((p) => p[1]));
        expect(bottom('a')).toBeGreaterThanOrEqual(120);
        expect(bottom('a')).not.toBe(bottom('b'));
        expect(square(pts(m, 'a'))).toBe(true);
    });

    it('routes any other pair of sides with square corners, ending at both pins', () => {
        const pairs: Wire[] = [
            { id: 'l', a: [0, 0], sa: 'bottom', b: [200, 200], sb: 'left' },
            { id: 'u', a: [0, 0], sa: 'right', b: [200, 30], sb: 'right' },
            { id: 'back', a: [300, 0], sa: 'right', b: [0, 100], sb: 'left' },
            { id: 'above', a: [0, 300], sa: 'bottom', b: [50, 0], sb: 'top' },
        ];
        const m = routeAll(pairs);
        for (const w of pairs) {
            const p = pts(m, w.id);
            expect(p[0]).toEqual(w.a);
            expect(p.at(-1)).toEqual(w.b);
            expect(square(p)).toBe(true);
        }
        expect(pts(m, 'l')).toHaveLength(3); // one corner where the two lines meet
    });

    it('puts the label at a share of the way along', () => {
        expect(
            along(
                [
                    [0, 0],
                    [0, 100],
                    [100, 100],
                ],
                0.75,
            ),
        ).toEqual([50, 100]);
    });

    it('cuts each bend at 45°, like an underground map', () => {
        const d = routeAll([down('e', [0, 0], [300, 200])]).get('e')?.d ?? '';
        expect(d).not.toContain('Q');
        // the cut of the first bend: from 14 above the corner to 14 along the track
        expect(d).toContain('L0,86 L14,100');
        expect(METRO.bends).toBe('diagonal');
    });

    it('runs edges that share a pin into its pill side by side, in the order of where they go', () => {
        const m = routeAll([down('r', [100, 0], [400, 300]), down('l', [100, 0], [-200, 300])]);
        const r = pts(m, 'r'),
            l = pts(m, 'l');
        // each on its own lane across the pin, the one going left on the left, a fan apart
        expect(l[0]).toEqual([100 - METRO.fan / 2, 0]);
        expect(r[0]).toEqual([100 + METRO.fan / 2, 0]);
        // straight out of the pill
        expect(r[1]?.[0]).toBe(r[0]?.[0]);
        // the pill is as long as its lanes
        expect(pillLength(1)).toBe(10);
        expect(pillLength(3)).toBe(10 + 2 * METRO.fan);
        // without lanes, they share the pin's middle
        expect(
            pts(routeAll([down('r', [100, 0], [400, 300]), down('l', [100, 0], [-200, 300])], [], ROUND), 'r')[0],
        ).toEqual([100, 0]);
    });

    it('turns aside below its source to a free corridor when a node of the row between stands in the way', () => {
        // the row between: a node right below the source, and the next one 240 further
        const row: [number, number, number, number][] = [
            [-100, 120, 100, 200],
            [140, 120, 340, 200],
        ];
        const p = pts(routeAll([down('e', [0, 0], [0, 400])], row), 'e');
        expect(p[0]).toEqual([0, 0]);
        expect(p.at(-1)).toEqual([0, 400]);
        // no run of the edge passes through a node of the row between
        const through = (q: readonly Point[]) =>
            q.slice(1).some((e, i) => {
                const s = q[i] ?? e;
                return row.some(([x0, y0, x1, y1]) => {
                    const xa = Math.min(s[0], e[0]),
                        xb = Math.max(s[0], e[0]),
                        ya = Math.min(s[1], e[1]),
                        yb = Math.max(s[1], e[1]);
                    return xb > x0 && xa < x1 && yb > y0 && ya < y1;
                });
            });
        expect(through(p)).toBe(false);
        // the corridor is the gap between the two nodes (or beside them), not the line straight down
        expect(p.some((q) => q[0] > 100 && q[0] < 140) || p.some((q) => q[0] < -100)).toBe(true);
    });

    it('lets flows whose runs do not meet share a track without one slipping above a flow it would then cross (D-116)', () => {
        // A far right; B from under A's start to its middle; C a short one starting just left of B
        const m = routeAll([
            down('A', [500, 0], [600, 300]),
            down('B', [100, 0], [550, 300]),
            down('C', [90, 0], [150, 300]),
        ]);
        const y = (id: string): number => pts(m, id)[1]?.[1] ?? NaN;
        // B, starting further right, above C: C on a track of its own below, not on A's track above B
        expect(y('C')).toBeGreaterThan(y('B'));
        expect(y('A')).toBeLessThan(y('B'));
    });

    it('runs an edge turned aside straight down into its target when that lies at its corridor (D-117)', () => {
        // a node right below both sources; both targets just left of it, 6 apart: one corridor for both
        const m = routeAll(
            [
                { id: 'a', a: [-5, 0], sa: 'bottom', b: [-100, 400], sb: 'top' },
                { id: 'b', a: [5, 0], sa: 'bottom', b: [-94, 400], sb: 'top' },
            ],
            [[-60, 120, 60, 200]],
        );
        const a = pts(m, 'a');
        // the lane is its target's line: straight down into it, no jog at its foot
        expect(a.at(-2)?.[0]).toBe(-100);
        // the other on its own lane beside it, a track off
        const b = pts(m, 'b');
        const laneB = b.find((p, k) => k > 0 && p[1] > 100)?.[0] ?? NaN;
        expect(Math.abs(laneB - -100)).toBeGreaterThanOrEqual(TRACK - 0.01);
    });

    it('makes corridors a few px apart one, so their lanes keep a track apart (D-117)', () => {
        // two edges past a node to targets 8 apart: each would take its target's line as its corridor
        const m = routeAll(
            [
                { id: 'a', a: [-5, 0], sa: 'bottom', b: [-300, 400], sb: 'top' },
                { id: 'b', a: [5, 0], sa: 'bottom', b: [-292, 400], sb: 'top' },
            ],
            [[-60, 120, 60, 200]],
        );
        const lane = (id: string): number => pts(m, id).find((p, k) => k > 0 && p[1] > 100)?.[0] ?? NaN;
        expect(Math.abs(lane('a') - lane('b'))).toBeGreaterThanOrEqual(TRACK - 0.01);
    });

    it('draws an edge as one smooth curve from pin to pin when asked (D-117)', () => {
        const m = routeAll([down('e', [0, 0], [300, 200])], [], { bends: 'curve', fan: 8 });
        expect(m.get('e')?.d).toMatch(/^M0,0 C0,\d+ 300,\d+ 300,200$/);
    });
});
