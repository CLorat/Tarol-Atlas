import { describe, expect, it } from 'vitest';
import { cellKey, planGraph, zoneMatrix, type PlanGraphInput } from './plangraph';
import { reach } from './graph/scene';

const t = (key: string, params?: Readonly<Record<string, string | number>>): string =>
    params ? `${key} ${JSON.stringify(params)}` : key;
type I = PlanGraphInput['interfaces'][number];
const flow = (id: string, ends: Partial<I>, ports = '443/tcp'): I => ({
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
    ports,
    state: 'Active',
    ...ends,
});
type R = PlanGraphInput['rules'][number];
const rule = (id: string, fields: Partial<R>): R => ({
    id,
    name: id,
    firewall: 'fw',
    action: 'Allow',
    sourceScope: 'Any',
    sourceZone: null,
    sourceSegment: null,
    destinationScope: 'Any',
    destinationZone: null,
    destinationSegment: null,
    ports: null,
    serves: [],
    state: 'Active',
    ...fields,
});

// the seed's shape: the driver app at AWS calls the TMS (a rule lets it through), the monitoring gateway in OT reaches the
// monitoring server on mon-01, which is in the server and the management network (only the server crossing has a rule),
// the TMS core writes its database within the server zone
const input = (): PlanGraphInput => ({
    interfaces: [
        flow('drv', { fromApplication: 'driver', toApplication: 'tms' }),
        flow('gw', { fromDevice: 'gateway', toApplication: 'mon' }, '8883/tcp'),
        flow('db', { fromApplication: 'tms', toDataStore: 'tmsdb' }, '5432/tcp'),
    ],
    applications: [
        { id: 'tms', name: 'TMS core', hosts: ['app'], state: 'InUse', system: 'TMS' },
        { id: 'driver', name: 'Driver app backend', hosts: ['k8s'], state: 'InUse', system: 'TMS' },
        { id: 'mon', name: 'Monitoring server', hosts: ['mon01'], state: 'InUse', system: 'TEMP' },
    ],
    dataStores: [{ id: 'tmsdb', name: 'TMS database', hosts: ['dbhost'], state: 'InUse', system: 'TMS' }],
    devices: [{ id: 'gateway', name: 'Monitoring gateway', segments: ['ot'], state: 'InUse' }],
    hosts: [
        { id: 'app', name: 'tms-app-01', segments: ['srv'], state: 'InUse' },
        { id: 'k8s', name: 'driver-app-k8s', segments: ['vpc'], state: 'InUse' },
        { id: 'dbhost', name: 'tms-db-01', segments: ['srv'], state: 'InUse' },
        { id: 'mon01', name: 'mon-01', segments: ['srv', 'mgmt'], state: 'InUse' },
    ],
    segments: [
        { id: 'srv', name: 'HAM-SRV', zone: 'server', state: 'Active', vlan: 20, subnet: null },
        { id: 'mgmt', name: 'HAM-MGMT', zone: 'management', state: 'Active', vlan: 10, subnet: null },
        { id: 'ot', name: 'HAM-2-OT', zone: 'otz', state: 'Active', vlan: 40, subnet: null },
        { id: 'vpc', name: 'AWS', zone: 'cloud', state: 'Active', vlan: null, subnet: null },
        { id: 'guest', name: 'GUEST', zone: 'guestz', state: 'Active', vlan: 90, subnet: null },
    ],
    zones: [
        { id: 'server', name: 'Server', trust: 'High' },
        { id: 'management', name: 'Management', trust: 'VeryHigh' },
        { id: 'otz', name: 'OT', trust: 'High' },
        { id: 'cloud', name: 'Cloud', trust: 'Medium' },
        { id: 'guestz', name: 'Guest', trust: 'Untrusted' },
    ],
    rules: [
        rule('Driver app to TMS', {
            sourceScope: 'InZone',
            sourceZone: 'cloud',
            destinationScope: 'InSegment',
            destinationSegment: 'srv',
            ports: '443/tcp',
        }),
        rule('OT to monitoring', {
            sourceScope: 'InZone',
            sourceZone: 'otz',
            destinationScope: 'InZone',
            destinationZone: 'server',
            ports: '8883/tcp',
        }),
    ],
    equipment: [{ id: 'fw', name: 'ham-fw-01' }],
    systems: [
        { id: 'TMS', name: 'TMS', ownerName: 'Transport' },
        { id: 'TEMP', name: 'Temperature monitoring', ownerName: 'Warehousing' },
    ],
    deviceSystems: [{ id: 'gateway', system: 'TEMP' }],
});

describe('the network plan as a graph', () => {
    const scene = planGraph(input(), new Set(), t);
    const group = (id: string) => scene.groups.find((g) => g.id === id)!;
    const nodes = (title: string) => scene.nodes.filter((n) => n.title === title);

    it('puts the zones from the outside to very high trust, left to right, a zone no flow crosses folded', () => {
        const xs = ['outside', 'guestz', 'cloud', 'server', 'management'].map((z) => group(`zone:${z}`).x);
        expect([...xs].sort((a, b) => a - b)).toEqual(xs);
        expect(group('zone:guestz')).toMatchObject({ collapsible: true, collapsed: true });
        expect(group('zone:server').collapsed).toBe(false);
        expect(group('zone:guestz').w).toBeLessThan(group('zone:server').w);
    });
    it('draws each segment’s hosts as frames holding what runs on them, each saying what it belongs to', () => {
        const host = group('host:srv:app');
        const tms = nodes('TMS core')[0]!;
        expect(tms.x).toBeGreaterThanOrEqual(host.x);
        expect(tms.y).toBeGreaterThanOrEqual(host.y);
        expect(tms.y + tms.h).toBeLessThanOrEqual(host.y + host.h);
        expect(tms.sub).toBe('TMS · Transport');
        expect(nodes('Monitoring gateway')[0]!.sub).toBe('Temperature monitoring · Warehousing');
    });
    it('draws a host in two segments in each, so each crossing has its own end', () => {
        expect(nodes('Monitoring server')).toHaveLength(2);
        expect(scene.edges.find((e) => e.id === 'flow:gw:otz>server')!.to[0]).toContain(':srv:');
        expect(scene.edges.find((e) => e.id === 'flow:gw:otz>management')!.to[0]).toContain(':mgmt:');
    });
    it('colours a crossing by whether a rule lets it through, names the rule, and greys a flow within a zone', () => {
        const kinds = Object.fromEntries(scene.edges.map((e) => [e.id, e.type]));
        expect(kinds['flow:drv:cloud>server']).toBe('covered');
        expect(kinds['flow:gw:otz>server']).toBe('covered');
        expect(kinds['flow:gw:otz>management']).toBe('norule');
        expect(kinds['flow:db:server>server']).toBe('inside');
        const gap = scene.edges.find((e) => e.id === 'flow:gw:otz>management')!;
        expect(gap.dashed).toBe(true);
        expect(gap.details?.rows).toContainEqual(['graph.plan.rule', 'graph.plan.none']);
        expect(scene.edges.find((e) => e.id === 'flow:drv:cloud>server')!.details?.rows).toContainEqual([
            'graph.plan.rule',
            'Driver app to TMS (ham-fw-01)',
        ]);
    });
    it('runs a flow into higher trust out of the right side and into the left', () => {
        const e = scene.edges.find((x) => x.id === 'flow:drv:cloud>server')!;
        const pinSide = (node: string, pin: string) =>
            scene.nodes.find((n) => n.id === node)!.pins.find((p) => p.id === pin)!.side;
        expect(pinSide(e.from[0], e.from[1])).toBe('right');
        expect(pinSide(e.to[0], e.to[1])).toBe('left');
    });
    it('opens a folded zone when asked, and lights up a flow’s ends when it is picked', () => {
        expect(
            planGraph(input(), new Set(['zone:guestz']), t).groups.find((g) => g.id === 'zone:guestz')?.collapsed,
        ).toBe(false);
        const lit = reach(scene, 'flow:gw:otz>management');
        expect([...lit.nodes].some((id) => id.includes(':gateway'))).toBe(true);
        expect([...lit.nodes].some((id) => id.includes(':tms'))).toBe(false);
    });
});

describe('the zone matrix (D-112)', () => {
    const m = zoneMatrix(input(), t);
    const cell = (from: string, to: string) => m.cells.get(cellKey(from, to));

    it('lists the zones by trust, the outside first, as rows and columns', () => {
        expect(m.zones.map((z) => z.id)).toEqual(['outside', 'guestz', 'cloud', 'otz', 'server', 'management']);
        expect(m.zones.find((z) => z.id === 'server')?.trust).toBe('enum.TrustLevel.High');
    });
    it('counts the flows from one zone to another and those no rule lets through', () => {
        expect(cell('otz', 'management')).toMatchObject({ flows: 1, norule: 1, inside: false, higher: true });
        expect(cell('otz', 'server')).toMatchObject({ flows: 1, norule: 0, higher: false });
        expect(cell('cloud', 'server')).toMatchObject({ flows: 1, norule: 0, higher: true, names: ['drv'] });
        expect(cell('server', 'server')).toMatchObject({ flows: 1, inside: true });
        expect(cell('guestz', 'server')).toBeUndefined();
    });
    it('counts a flow once in a cell, however many ends it has there', () => {
        const more = input();
        // a second host for the TMS core in the server zone: the driver app's flow has two ends there
        const twice: PlanGraphInput = {
            ...more,
            hosts: [...more.hosts, { id: 'app2', name: 'tms-app-02', segments: ['srv'], state: 'InUse' }],
            applications: more.applications.map((a) => (a.id === 'tms' ? { ...a, hosts: ['app', 'app2'] } : a)),
        };
        expect(zoneMatrix(twice, t).cells.get(cellKey('cloud', 'server'))?.flows).toBe(1);
    });
    it('opens a cell as a graph of its two zones and only the flows between them', () => {
        // and a flow within OT, which the cell OT → Management leaves out
        const base = input();
        const withOt: PlanGraphInput = {
            ...base,
            interfaces: [...base.interfaces, flow('ot', { fromDevice: 'sensor', toDevice: 'gateway' })],
            devices: [...base.devices, { id: 'sensor', name: 'Cold store sensor', segments: ['ot'], state: 'InUse' }],
        };
        expect(zoneMatrix(withOt, t).cells.get(cellKey('otz', 'otz'))?.flows).toBe(1);
        const scene = planGraph(withOt, new Set(), t, ['otz', 'management']);
        expect(
            scene.groups
                .filter((g) => g.id.startsWith('zone:'))
                .map((g) => g.id)
                .sort(),
        ).toEqual(['zone:management', 'zone:otz']);
        expect(scene.edges.map((e) => e.id)).toEqual(['flow:gw:otz>management']);
        expect(scene.groups.find((g) => g.id === 'zone:otz')).toMatchObject({ collapsed: false, collapsible: false });
    });
});
