import { describe, expect, it } from 'vitest';
import type { Edge, Group, Node, Scene } from './scene';
import { spread } from './spread';
import { TRACK } from './route';

const node = (id: string, x: number, y: number): Node => ({
    id,
    x,
    y,
    w: 100,
    h: 40,
    kind: '',
    title: id,
    href: null,
    tone: 'flow',
    pins: [
        { id: 'out', label: '', side: 'bottom', at: 50, type: 'flow' },
        { id: 'in', label: '', side: 'top', at: 50, type: 'flow' },
    ],
});
const edge = (from: string, to: string): Edge => ({
    id: `${from}>${to}`,
    from: [from, 'out'],
    to: [to, 'in'],
    type: 'flow',
    summary: '',
});
const overlap = (p: Node, q: Node): boolean => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;

// two rows 60 apart: room for a few tracks, not for many
const rows = (n: number, frame = false): Scene => {
    const top = Array.from({ length: n }, (_, i) => node(`t${i}`, i * 140, 0));
    const bottom = Array.from({ length: n }, (_, i) => node(`b${i}`, i * 140, 100));
    const groups: Group[] = frame ? [{ id: 'g', x: -10, y: -10, w: n * 140, h: 160, title: '', tone: '' }] : [];
    // every top node to the bottom node one further right: their runs overlap, so each needs its own track
    const edges = top.map((_, i) => edge(`t${i}`, `b${(i + 3) % n}`));
    return { nodes: [...top, ...bottom], edges, groups, legend: [] };
};
const gap = (s: Scene): number =>
    Math.min(...s.nodes.filter((n) => n.id.startsWith('b')).map((n) => n.y)) -
    Math.max(...s.nodes.filter((n) => n.id.startsWith('t')).map((n) => n.y + n.h));

describe('room for the bundles (D-114)', () => {
    it('leaves a gap alone when its edges need no tracks side by side', () => {
        const base = rows(4);
        // each straight down, or one bend each without overlapping runs: one track at most
        const s = { ...base, edges: [edge('t0', 'b0'), edge('t1', 'b1'), edge('t2', 'b3')] };
        expect(gap(spread(s))).toBe(gap(s));
    });
    it('widens a gap by the room its many tracks lack, two tracks to spare', () => {
        const s = rows(12);
        const wide = spread(s);
        expect(gap(wide)).toBeGreaterThan(gap(s));
        // the tracks and their verge fit between the stubs out of and into the pins
        expect(gap(wide)).toBeGreaterThanOrEqual(6 * TRACK);
    });
    it('only moves things apart: nothing comes to overlap, a frame across the gap grows with it', () => {
        const s = rows(12, true);
        const wide = spread(s);
        for (const p of wide.nodes) for (const q of wide.nodes) if (p !== q) expect(overlap(p, q)).toBe(false);
        expect(wide.groups[0]?.h).toBeGreaterThan(s.groups[0]?.h ?? 0);
        // the top row stays where it was
        expect(wide.nodes.find((n) => n.id === 't0')?.y).toBe(0);
    });
});
