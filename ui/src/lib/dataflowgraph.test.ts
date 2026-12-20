import { describe, expect, it } from 'vitest';
import { categoryLanes, systemsView, type DataflowInput } from './dataflowgraph';
import { reach } from './graph/scene';

const t = (key: string, params?: Readonly<Record<string, string | number>>): string =>
    params ? `${key} ${JSON.stringify(params)}` : key;
type I = DataflowInput['interfaces'][number];
const iface = (id: string, from: Partial<I>, to: Partial<I>, data: string[], extra: Partial<I> = {}): I => ({
    id,
    name: id,
    kind: 'Automatic',
    fromDevice: null,
    fromApplication: null,
    fromDataStore: null,
    fromExternal: null,
    toDevice: null,
    toApplication: null,
    toDataStore: null,
    toExternal: null,
    protocol: 'HTTPS',
    ports: '443/tcp',
    data,
    frequency: null,
    state: 'Active',
    ...from,
    ...to,
    ...extra,
});

// the seed's TMS: the driver app (a part of the TMS) to the TMS core to its database, the proof of delivery filed by hand
// to a customer's portal; and the telematics portal feeding the TMS core
const input = (): DataflowInput => ({
    interfaces: [
        iface('drv', { fromApplication: 'driver' }, { toApplication: 'core' }, ['orders', 'pod']),
        iface('db', { fromApplication: 'core' }, { toDataStore: 'tmsdb' }, ['orders'], {
            protocol: 'PostgreSQL',
            ports: '5432/tcp',
        }),
        iface('portal', { fromApplication: 'driver' }, { toExternal: 'Customer portal' }, ['pod'], {
            kind: 'FileTransfer',
            protocol: null,
            ports: null,
        }),
        iface('tele', { fromApplication: 'telematics' }, { toApplication: 'core' }, ['positions']),
        iface('old', { fromApplication: 'core' }, { toApplication: 'driver' }, ['orders'], { state: 'Retired' }),
    ],
    applications: [
        { id: 'driver', name: 'Driver app backend', system: 'driverapp', hosts: [], state: 'InUse' },
        { id: 'core', name: 'TMS core', system: 'tms', hosts: [], state: 'InUse' },
        { id: 'telematics', name: 'Telematics portal', system: 'tele', hosts: [], state: 'InUse' },
    ],
    stores: [{ id: 'tmsdb', name: 'TMS database', system: 'tms', kind: 'Database', hosts: [], state: 'InUse' }],
    devices: [],
    categories: [
        { id: 'orders', name: 'Orders and tours', personal: true, subjects: ['Customers'] },
        { id: 'pod', name: 'Proof of delivery', personal: true, subjects: ['Customers', 'Drivers'] },
        { id: 'positions', name: 'Positions', personal: true, subjects: ['Drivers'] },
        { id: 'weights', name: 'Weights', personal: false, subjects: [] },
    ],
    systems: [
        { id: 'tms', name: 'TMS', parent: null },
        { id: 'driverapp', name: 'Driver app', parent: 'tms' },
        { id: 'tele', name: 'Telematics', parent: null },
    ],
});

describe('the applications view', () => {
    const scene = systemsView(input(), t);
    const node = (id: string) => scene.nodes.find((n) => n.id === id)!;
    const frame = (id: string) => scene.groups.find((g) => g.id === `frame:${id}`)!;
    const inside = (n: string, g: string) =>
        node(n).x >= frame(g).x &&
        node(n).x + node(n).w <= frame(g).x + frame(g).w &&
        node(n).y >= frame(g).y &&
        node(n).y + node(n).h <= frame(g).y + frame(g).h;

    it('puts a part’s component in its whole’s frame, and the outside in a frame of its own at the right', () => {
        expect(inside('driver', 'tms')).toBe(true);
        expect(inside('tmsdb', 'tms')).toBe(true);
        expect(inside('telematics', 'tele')).toBe(true);
        expect(inside('ext:Customer portal', 'outside')).toBe(true);
        expect(node('ext:Customer portal').x).toBeGreaterThan(node('tmsdb').x);
    });
    it('runs left to right along the interfaces, a retired one left out', () => {
        expect(node('driver').x).toBeLessThan(node('core').x);
        expect(node('core').x).toBeLessThan(node('tmsdb').x);
        expect(scene.edges.some((e) => e.id === 'if:old')).toBe(false);
    });
    it('gives each interface a pin on both ends: the protocol where it comes in, the data where it goes out', () => {
        expect(node('core').pins.find((p) => p.id === 'in:db')).toBeUndefined();
        expect(node('tmsdb').pins.find((p) => p.id === 'in:db')?.label).toBe('PostgreSQL · 5432/tcp');
        expect(node('driver').pins.find((p) => p.id === 'out:drv')?.label).toBe('Orders and tours, Proof of delivery');
        expect(node('ext:Customer portal').pins.find((p) => p.id === 'in:portal')?.label).toBe(
            'graph.data.manual.FileTransfer',
        );
    });
    it('colours an edge by the first data it carries and dashes one people carry out', () => {
        expect(scene.edges.find((e) => e.id === 'if:drv')).toMatchObject({ type: 'cat0', dashed: false });
        expect(scene.edges.find((e) => e.id === 'if:portal')).toMatchObject({ type: 'cat1', dashed: true });
        expect(scene.legend.map((l) => l.type)).toEqual(['cat0', 'cat1', 'cat2']);
    });
    it('puts a component level with what feeds it in its frame', () => {
        const out = node('core').y + node('core').pins.find((p) => p.id === 'out:db')!.at;
        expect(node('tmsdb').y + node('tmsdb').pins.find((p) => p.id === 'in:db')!.at).toBe(out);
    });
    it('lights up where the picked component’s data comes from and goes to, not what only shares a neighbour', () => {
        const lit = reach(scene, 'driver');
        expect(lit.nodes.has('core')).toBe(true);
        expect(lit.nodes.has('tmsdb')).toBe(true);
        expect(lit.nodes.has('telematics')).toBe(false);
    });
});

describe('the lanes by data category', () => {
    const scene = categoryLanes(input(), t);
    it('has one lane per category that is carried, saying whose personal data it is', () => {
        expect(scene.groups.map((g) => g.title)).toEqual(['Orders and tours', 'Proof of delivery', 'Positions']);
        expect(scene.groups[1]!.sub).toContain('enum.DataSubject.Customers, enum.DataSubject.Drivers');
    });
    it('shows a component in every lane it handles, and only the interfaces carrying that data', () => {
        expect(scene.nodes.filter((n) => n.title === 'Driver app backend')).toHaveLength(2);
        expect(scene.edges.filter((e) => e.id.startsWith('orders|')).map((e) => e.id)).toEqual([
            'orders|drv',
            'orders|db',
        ]);
        expect(scene.edges.find((e) => e.id === 'pod|portal')).toMatchObject({
            dashed: true,
            label: 'graph.data.manual.FileTransfer',
        });
    });
});
