import { describe, expect, it } from 'vitest';
import { along, routeAll, STUB, type Wire } from './route';
import type { Point } from './scene';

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
        expect(m.get('e')?.d).toContain('L0,92 Q0,100 8,100'); // the bends are rounded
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
        const m = routeAll([down('e', [0, 0], [300, 400])], [[-50, 100, 400, 250]]);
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
});
