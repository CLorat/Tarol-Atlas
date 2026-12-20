import { describe, expect, it } from 'vitest';
import { infraLayers, type InfraInput } from './infragraph';
import { reach } from './graph/scene';

const t = (key: string, params?: Readonly<Record<string, string | number>>): string =>
    params ? `${key} ${JSON.stringify(params)}` : key;
type H = InfraInput['hosts'][number];
type E = InfraInput['equipment'][number];
const host = (id: string, kind: H['kind'], runsOn: string | null = null): H => ({
    id,
    name: id,
    kind,
    runsOn,
    state: 'InUse',
    operatingSystemName: 'Linux',
});
const eq = (id: string, kind: E['kind'], dependsOn: string[] = [], redundantWith: string | null = null): E => ({
    id,
    name: id,
    kind,
    model: null,
    dependsOn,
    redundantWith,
    state: 'InUse',
});

// the seed's server room in small: TMS and WMS on VMs on a cluster of two servers, switches, a SAN, two PDUs, one UPS
const input = (): InfraInput => ({
    systems: [
        { id: 'tms', name: 'TMS', parent: null, state: 'InUse' },
        { id: 'driverapp', name: 'Driver app', parent: 'tms', state: 'InUse' },
        { id: 'wms', name: 'WMS', parent: null, state: 'InUse' },
    ],
    applications: [
        { id: 'core', name: 'TMS core', system: 'tms', hosts: ['vm1', 'vm2'], state: 'InUse' },
        { id: 'driver', name: 'Driver app backend', system: 'driverapp', hosts: ['vm1'], state: 'InUse' },
        { id: 'wmscore', name: 'WMS core', system: 'wms', hosts: ['vm3'], state: 'InUse' },
        { id: 'idle', name: 'On no host', system: 'wms', hosts: [], state: 'InUse' },
    ],
    stores: [{ id: 'db', name: 'TMS database', system: 'tms', hosts: ['vm2'], state: 'InUse' }],
    hosts: [
        host('vm1', 'Virtual', 'cl'),
        host('vm2', 'Virtual', 'cl'),
        host('vm3', 'Virtual', 'cl'),
        host('cl', 'Cluster'),
        host('esx1', 'Physical'),
        host('esx2', 'Physical'),
    ],
    members: [
        { id: 'esx1', memberOf: 'cl', dependsOn: ['pdua', 'pdub', 'sw1', 'san'] },
        { id: 'esx2', memberOf: 'cl', dependsOn: ['pdua', 'pdub', 'sw1', 'san'] },
    ],
    equipment: [
        eq('sw1', 'Switch', ['pdua']),
        eq('san', 'SanStorage', ['pdua', 'pdub']),
        eq('pdua', 'Pdu', ['ups'], 'pdub'),
        eq('pdub', 'Pdu', ['ups']),
        eq('ups', 'Ups'),
    ],
});

describe('the layers down to the power supply', () => {
    const scene = infraLayers(input(), new Set(), t);
    const node = (id: string) => scene.nodes.find((n) => n.id === id)!;

    it('puts each item in its layer, top to bottom', () => {
        const order = ['tms', 'core', 'vm1', 'cl', 'esx1', 'sw1', 'pdua', 'ups'].map((id) => node(id).y);
        expect([...order].sort((a, b) => a - b)).toEqual(order);
        expect(new Set(order).size).toBe(order.length);
        expect(node('driver').y).toBe(node('core').y);
        expect(scene.nodes.some((n) => n.id === 'idle')).toBe(false);
    });
    it('folds a part’s components into its whole system', () => {
        expect(scene.edges.some((e) => e.from[0] === 'tms' && e.to[0] === 'driver')).toBe(true);
        expect(scene.nodes.some((n) => n.id === 'driverapp')).toBe(false);
    });
    it('types each dependency by what the equipment supplies, with a pin per need on the bottom edge', () => {
        const need = (a: string, b: string) => scene.edges.find((e) => e.from[0] === a && e.to[0] === b)?.type;
        expect(need('esx1', 'pdua')).toBe('power');
        expect(need('esx1', 'san')).toBe('storage');
        expect(need('esx1', 'sw1')).toBe('network');
        expect(need('cl', 'esx1')).toBe('member');
        expect(need('vm1', 'cl')).toBe('compute');
        expect(
            node('esx1')
                .pins.filter((p) => p.side === 'bottom')
                .map((p) => p.type)
                .sort(),
        ).toEqual(['network', 'power', 'storage']);
        expect(node('ups').pins.map((p) => p.side)).toEqual(['top']);
    });
    it('frames partners together', () => {
        const pair = scene.groups.find((g) => g.id === 'pair:pdua')!;
        expect(pair.x).toBeLessThanOrEqual(Math.min(node('pdua').x, node('pdub').x));
        expect(pair.x + pair.w).toBeGreaterThanOrEqual(Math.max(node('pdua').x, node('pdub').x) + node('pdua').w);
    });
    it('lights up everything a picked system depends on, down to the power, and not the other system', () => {
        const lit = reach(scene, 'tms');
        for (const id of ['core', 'db', 'vm1', 'vm2', 'cl', 'esx1', 'san', 'sw1', 'pdua', 'pdub', 'ups'])
            expect(lit.nodes.has(id)).toBe(true);
        expect(lit.nodes.has('wmscore')).toBe(false);
        expect(lit.nodes.has('vm3')).toBe(false);
    });
    it('folds a parent’s items in one node only when asked, while the layer is not crowded', () => {
        expect(scene.groups.find((g) => g.id === 'fold:2:cl')).toMatchObject({ collapsible: true, collapsed: false });
        const folded = infraLayers(input(), new Set(['fold:2:cl']), t);
        expect(folded.nodes.some((n) => n.id === 'vm1')).toBe(false);
        expect(folded.nodes.find((n) => n.id === 'fold:2:cl')?.title).toContain('"count":3');
        expect(folded.edges.find((e) => e.from[0] === 'core')?.to[0]).toBe('fold:2:cl');
        expect(folded.edges.some((e) => e.from[0] === 'fold:2:cl' && e.to[0] === 'cl')).toBe(true);
    });
});

describe('far more than the seed', () => {
    // 40 systems with 5 applications each, 400 virtual machines on 4 clusters of 6 servers, 30 switches, 8 PDUs, 2 UPS
    const big = (): InfraInput => {
        const systems = Array.from({ length: 40 }, (_, i) => ({
            id: `s${i}`,
            name: `System ${i}`,
            parent: null,
            state: 'InUse' as const,
        }));
        const vms = Array.from({ length: 400 }, (_, i) => host(`vm${i}`, 'Virtual', `cl${i % 4}`));
        const applications = Array.from({ length: 200 }, (_, i) => ({
            id: `a${i}`,
            name: `App ${i}`,
            system: `s${i % 40}`,
            hosts: [`vm${i}`, `vm${i + 200}`],
            state: 'InUse' as const,
        }));
        const clusters = Array.from({ length: 4 }, (_, i) => host(`cl${i}`, 'Cluster'));
        const servers = Array.from({ length: 24 }, (_, i) => host(`esx${i}`, 'Physical'));
        const switches = Array.from({ length: 30 }, (_, i) => eq(`sw${i}`, 'Switch', [`pdu${i % 8}`]));
        const pdus = Array.from({ length: 8 }, (_, i) => eq(`pdu${i}`, 'Pdu', [`ups${i % 2}`]));
        return {
            systems,
            applications,
            stores: [],
            hosts: [...vms, ...clusters, ...servers],
            members: servers.map((s, i) => ({
                id: s.id,
                memberOf: `cl${i % 4}`,
                dependsOn: [`sw${i}`, `pdu${i % 8}`],
            })),
            equipment: [...switches, ...pdus, eq('ups0', 'Ups'), eq('ups1', 'Ups')],
        };
    };
    it('folds the crowded layers so 700 items stay a picture of a few dozen nodes, in well under a second', () => {
        const t0 = performance.now();
        const scene = infraLayers(big(), new Set(), t);
        const ms = performance.now() - t0;
        expect(scene.nodes.filter((n) => n.id.startsWith('fold:2:'))).toHaveLength(4);
        expect(scene.nodes.length).toBeLessThan(120);
        expect(ms).toBeLessThan(1000);
        // one opened: its 100 machines are drawn, the others stay folded
        const opened = infraLayers(big(), new Set(['fold:2:cl0']), t);
        expect(opened.nodes.filter((n) => n.id.startsWith('vm'))).toHaveLength(100);
    });
});
