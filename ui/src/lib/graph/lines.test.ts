import { describe, expect, it } from 'vitest';
import { belonging, dash, palette } from './lines';
import type { Node, Scene } from './scene';

const node = (id: string, x: number, y: number): Node => ({
    id,
    x,
    y,
    w: 100,
    h: 40,
    kind: '',
    title: id,
    href: null,
    tone: '',
    pins: [],
});
const scene: Scene = {
    nodes: [node('a', 10, 10), node('b', 300, 10), node('c', 600, 10), node('d', 800, 10)],
    groups: [
        // a band across everything, and two frames inside it
        { id: 'lane', x: 0, y: 0, w: 1000, h: 100, title: 'Lane', tone: '', band: true },
        { id: 'tms', x: 0, y: 0, w: 200, h: 60, title: 'TMS', tone: '' },
        { id: 'wms', x: 280, y: 0, w: 200, h: 60, title: 'WMS', tone: '' },
        // a host inside the TMS frame, around a
        { id: 'host', x: 5, y: 5, w: 150, h: 50, title: 'host-01', tone: '' },
    ],
    edges: [
        { id: 'ab', from: ['a', 'o'], to: ['b', 'i'], type: 'flow', summary: '' },
        { id: 'ba', from: ['b', 'o'], to: ['a', 'i'], type: 'flow', summary: '' },
        { id: 'ca', from: ['c', 'o'], to: ['a', 'i'], type: 'flow', summary: '' },
        { id: 'own', from: ['a', 'o'], to: ['c', 'i'], type: 'flow', summary: '', belongs: 'Payroll' },
        { id: 'cd', from: ['c', 'o'], to: ['d', 'i'], type: 'flow', summary: '' },
    ],
    legend: [],
};

describe('how lines are drawn, as a person sets it (D-115)', () => {
    const b = belonging(scene);
    it('gives each edge what it belongs to: the smallest frame its source sits in, or its own', () => {
        expect(b.of.get('ab')).toBe('host-01');
        expect(b.of.get('ba')).toBe('WMS');
        // c sits only in the band: its target's frame first
        expect(b.of.get('ca')).toBe('host-01');
        expect(b.of.get('own')).toBe('Payroll');
        // neither end in a frame: the band
        expect(b.of.get('cd')).toBe('Lane');
    });
    it('colours what they belong to apart, in the order they first appear', () => {
        expect([...b.colours.keys()]).toEqual(['host-01', 'WMS', 'Payroll', 'Lane']);
        expect([...b.colours.values()]).toEqual(palette.slice(0, 4));
    });
    it('dashes or dots a kind as set, and draws it as the view does by default', () => {
        expect(dash('solid', { dashed: true })).toBeUndefined();
        expect(dash('dashed', {})).toBe('7 5');
        expect(dash('dotted', {})).toBe('0.1 6');
        expect(dash('auto', { dashed: true })).toBe('7 5');
        expect(dash('auto', {})).toBeUndefined();
    });
});
