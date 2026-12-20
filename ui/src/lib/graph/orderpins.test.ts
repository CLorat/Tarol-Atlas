import { describe, expect, it } from 'vitest';
import type { Node, Scene } from './scene';
import { orderPins } from './spread';

const card = (id: string, x: number, y: number, free: boolean, pins: Node['pins'] = []): Node => ({
    id,
    x,
    y,
    w: 200,
    h: 60,
    kind: '',
    title: id,
    href: null,
    tone: '',
    pins,
    ...(free ? { freePins: true } : {}),
});
// a server whose storage pin sits right of its network pin, its storage on the left below, its network on the right
const server = (free: boolean): Node =>
    card('esx', 300, 0, free, [
        { id: 'network', label: '', side: 'bottom', at: 60, type: 'network' },
        { id: 'storage', label: '', side: 'bottom', at: 100, type: 'storage' },
        { id: 'power', label: '', side: 'bottom', at: 140, type: 'power' },
        { id: 'up', label: '', side: 'top', at: 100, type: 'compute' },
    ]);
const target = (id: string, x: number): Node =>
    card(id, x, 200, false, [{ id: 'in', label: '', side: 'top', at: 100, type: '' }]);
const scene = (free: boolean): Scene => ({
    nodes: [server(free), target('san', 0), target('switch', 700)],
    edges: [
        { id: 'n', from: ['esx', 'network'], to: ['switch', 'in'], type: 'network', summary: '' },
        { id: 's', from: ['esx', 'storage'], to: ['san', 'in'], type: 'storage', summary: '' },
    ],
    groups: [],
    legend: [],
});
const at = (s: Scene, pin: string): number | undefined =>
    s.nodes.find((n) => n.id === 'esx')?.pins.find((p) => p.id === pin)?.at;

describe('pins facing where their edges go (D-116)', () => {
    it('gives a card’s free pins the places along their side in the order of where their edges go', () => {
        const s = orderPins(scene(true));
        // storage goes left, network right: they swap places
        expect(at(s, 'storage')).toBe(60);
        expect(at(s, 'network')).toBe(100);
        // a pin without edges keeps its place; the places themselves stay
        expect(at(s, 'power')).toBe(140);
        expect(at(s, 'up')).toBe(100);
    });
    it('leaves pins alone whose card doesn’t free them', () => {
        const s = orderPins(scene(false));
        expect(at(s, 'storage')).toBe(100);
        expect(at(s, 'network')).toBe(60);
    });
});
