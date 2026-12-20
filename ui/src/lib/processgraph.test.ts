import { describe, expect, it } from 'vitest';
import type { ProcessGraphInput } from './processgraph';
import { acyclic, columns, processFocus, processLandscape, wires } from './processgraph';
import { path, reach, type Scene } from './graph/scene';

const t = (key: string, params?: Readonly<Record<string, string | number>>): string =>
    params ? `${key} ${JSON.stringify(params)}` : key;

type P = ProcessGraphInput['processes'][number];
type F = ProcessGraphInput['flows'][number];
const proc = (id: string, kind: P['kind'], area: string, domains: string[], deliversTo: string[] = []): P => ({
    id,
    name: id,
    kind,
    area,
    domains,
    deliversTo,
    state: 'Active',
    sites: ['HAM'],
});
const flow = (
    id: string,
    process: string,
    direction: F['direction'],
    subject: string,
    to: Partial<Pick<F, 'party' | 'vendor' | 'counterpart'>>,
): F => ({
    id,
    process,
    direction,
    subject,
    party: to.party ?? null,
    vendor: to.vendor ?? null,
    counterpart: to.counterpart ?? null,
    categories: [],
    applications: [],
    state: 'Active',
});

// the seed's shape: warehousing hands to transport, transport returns to warehousing, HR supplies drivers
const input = (flows: F[] = []): ProcessGraphInput => ({
    processes: [
        proc('Inbound', 'ValueCreating', 'Warehousing', ['W'], ['Storage']),
        proc('Storage', 'ValueCreating', 'Warehousing', ['W'], ['Picking']),
        proc('Picking', 'ValueCreating', 'Warehousing', ['W'], ['Line haul', 'Regional']),
        proc('Line haul', 'ValueCreating', 'Transport', ['T'], ['Regional']),
        proc('Regional', 'ValueCreating', 'Transport', ['T'], ['Inbound']),
        proc('Dispatch', 'Management', 'Transport', ['T'], ['Line haul', 'Regional']),
        proc('Hiring', 'Supporting', 'HR', ['W', 'T'], ['Dispatch', 'Line haul']),
    ],
    flows,
    domains: [
        { id: 'T', name: 'Transport', parent: null, state: 'Active' },
        { id: 'W', name: 'Warehousing', parent: null, state: 'Active' },
    ],
    areas: [
        { id: 'Warehousing', name: 'Warehousing' },
        { id: 'Transport', name: 'Transport' },
        { id: 'HR', name: 'HR' },
    ],
    parties: [{ id: 'Customers', name: 'Customers' }],
    vendors: [{ id: 'Webfleet', name: 'Webfleet' }],
    categories: [],
    applications: [],
});
const hand = (i: ProcessGraphInput): (readonly [string, string])[] =>
    i.processes.flatMap((p) => p.deliversTo.map((d) => [p.id, d] as const));

describe('the handovers laid out left to right', () => {
    it('drop the return into an earlier domain to break the cycle, and keep the forward handovers', () => {
        const kept = acyclic(input(), hand(input()));
        expect(kept).not.toContainEqual(['Regional', 'Inbound']);
        expect(kept).toContainEqual(['Picking', 'Line haul']);
        expect(kept).toContainEqual(['Line haul', 'Regional']);
    });
    it('put a supporting process just before the first process it hands to', () => {
        const i = input();
        const col = columns(i.processes, acyclic(i, hand(i)));
        expect(col.get('Inbound')).toBe(0);
        expect(col.get('Line haul')).toBe(3);
        expect(col.get('Dispatch')).toBe(2);
        expect(col.get('Hiring')).toBe(1);
        expect(col.get('Storage')).toBe(1);
    });
});

describe('the flows wired pin to pin', () => {
    it('pair a delivery with the matching receipt, ignoring case, and mark a one-sided one', () => {
        const live = new Set(input().processes.map((p) => p.id));
        const paired = wires(
            [
                flow('a', 'Dispatch', 'Output', 'Tour plans', { counterpart: 'Regional' }),
                flow('b', 'Regional', 'Input', 'tour PLANS', { counterpart: 'Dispatch' }),
            ],
            live,
        );
        expect(paired).toEqual([
            expect.objectContaining({ from: ['Dispatch', 'out:a'], to: ['Regional', 'in:b'], paired: true }),
        ]);
        const single = wires([flow('a', 'Dispatch', 'Output', 'Tour plans', { counterpart: 'Regional' })], live);
        expect(single).toEqual([expect.objectContaining({ to: ['Regional', 'takes'], paired: false })]);
        const received = wires([flow('b', 'Regional', 'Input', 'Tour plans', { counterpart: 'Dispatch' })], live);
        expect(received).toEqual([
            expect.objectContaining({ from: ['Dispatch', 'hands'], to: ['Regional', 'in:b'], paired: false }),
        ]);
    });
});

describe('the landscape', () => {
    const flows = [
        flow('o', 'Dispatch', 'Input', 'Transport orders', { party: 'Customers' }),
        flow('v', 'Dispatch', 'Input', 'Positions', { vendor: 'Webfleet' }),
        flow('a', 'Dispatch', 'Output', 'Tour plans', { counterpart: 'Regional' }),
    ];
    const scene = processLandscape(input(flows), new Set(), t);
    const node = (id: string) => scene.nodes.find((n) => n.id === id)!;
    const pinY = (id: string, pin: string) => node(id).y + node(id).pins.find((p) => p.id === pin)!.at;

    it('puts an outside party level with the pin it feeds, so its edge is straight', () => {
        expect(pinY('from:Customers', 'out')).toBe(pinY('Dispatch', 'in:o'));
        // two outside nodes can't both sit level with pins one row apart: the second goes below, its edge curves
        expect(pinY('from:Webfleet', 'out')).toBeGreaterThan(pinY('from:Customers', 'out'));
    });
    it('puts a process level with the one it takes over from in its lane', () => {
        expect(pinY('Storage', 'takes')).toBe(pinY('Inbound', 'hands'));
        expect(pinY('Picking', 'takes')).toBe(pinY('Storage', 'hands'));
    });
    it('draws a flow instead of the handover it details, dashed when only one side records it', () => {
        expect(scene.edges.find((e) => e.id === 'flow:a')).toMatchObject({ dashed: true, to: ['Regional', 'takes'] });
        expect(scene.edges.some((e) => e.id === 'handover:Dispatch>Regional')).toBe(false);
        expect(scene.edges.some((e) => e.id === 'handover:Dispatch>Line haul')).toBe(true);
    });
    it('runs the returning handover below the nodes', () => {
        expect(scene.edges.find((e) => e.id === 'handover:Regional>Inbound')?.route).toBe('loop');
    });
    it('orders the lanes: management, the core in the goods’ way (Warehousing hands more to Transport than it takes back), supporting', () => {
        expect(scene.groups.filter((g) => g.band).map((g) => g.title)).toEqual(['Warehousing', 'Transport', 'HR']);
    });
    it('ends the edges of a collapsed lane at the lane’s node', () => {
        const folded = processLandscape(input(flows), new Set(['lane:Transport']), t);
        expect(folded.nodes.some((n) => n.id === 'Dispatch')).toBe(false);
        expect(folded.edges.find((e) => e.id === 'flow:o')?.to).toEqual(['lane:Transport', 'takes']);
        expect(folded.edges.find((e) => e.id === 'handover:Picking>Line haul')?.to).toEqual([
            'lane:Transport',
            'takes',
        ]);
        expect(folded.edges.some((e) => e.from[0] === e.to[0])).toBe(false);
    });
});

describe('one process in focus', () => {
    it('shows what it receives on the left and delivers on the right, each level with its pin', () => {
        const scene = processFocus(
            input([flow('o', 'Dispatch', 'Input', 'Transport orders', { party: 'Customers' })]),
            'Dispatch',
            t,
        )!;
        const n = (id: string) => scene.nodes.find((x) => x.id === id)!;
        expect(n('l:Hiring').y + 22).toBe(n('Dispatch').y + n('Dispatch').pins.find((p) => p.id === 'takes')!.at);
        expect(n('l:Customers').y + 22).toBe(n('Dispatch').y + n('Dispatch').pins.find((p) => p.id === 'in:o')!.at);
        expect(n('l:Hiring').x).toBeLessThan(n('Dispatch').x);
        expect(n('r:Line haul').x).toBeGreaterThan(n('Dispatch').x);
        expect(processFocus(input(), 'nobody', t)).toBeNull();
    });
});

describe('a picked item lights up its chain', () => {
    const node = (id: string) => ({
        id,
        x: 0,
        y: 0,
        w: 10,
        h: 10,
        kind: '',
        title: id,
        href: null,
        pins: [],
        tone: '',
    });
    const edge = (from: string, to: string) => ({
        id: `${from}>${to}`,
        from: [from, 'o'] as const,
        to: [to, 'i'] as const,
        type: 'x',
        summary: '',
    });
    // a → b → c, and d → b: picking b lights a, c and d; picking c lights b, a and d upstream but not a sibling of c
    const scene: Scene = {
        nodes: ['a', 'b', 'c', 'd', 'e'].map(node),
        edges: [edge('a', 'b'), edge('b', 'c'), edge('d', 'b'), edge('b', 'e')],
        groups: [],
        legend: [],
    };
    it('follows the edges both ways as far as they go, never sideways', () => {
        expect([...reach(scene, 'c').nodes].sort()).toEqual(['a', 'b', 'c', 'd']);
        expect([...reach(scene, 'b').nodes].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    });
    it('goes one step for neighbours only', () => {
        expect([...reach(scene, 'a', 'neighbours').nodes].sort()).toEqual(['a', 'b']);
    });
});

describe('an edge between two pins', () => {
    it('is a straight line when the pins are level, and leaves a pin straight out of its side otherwise', () => {
        expect(path([0, 50], 'right', [200, 50], 'left').d).toBe('M0,50 H200');
        const d = path([0, 50], 'right', [200, 90], 'left').d;
        expect(d).toMatch(/^M0,50 C\d+,50 \d+,90 200,90$/);
    });
});
