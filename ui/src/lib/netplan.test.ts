import { describe, expect, it } from 'vitest';
import { cell, networkPlan, outside, type PlanInput } from './netplan';

type Interface = PlanInput['interfaces'][number];
const flow = (name: string, ends: Partial<Interface>, kind: Interface['kind'] = 'Automatic'): Interface => ({
    id: name,
    name,
    kind,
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
    state: 'Active',
    ...ends,
});

const input = (interfaces: Interface[]): PlanInput => ({
    interfaces,
    applications: [
        { id: 'tms', name: 'TMS core', hosts: ['app'], state: 'InUse' },
        { id: 'driver', name: 'Driver app backend', hosts: ['k8s'], state: 'InUse' },
        { id: 'portal', name: 'Telematics portal', hosts: ['saas'], state: 'InUse' },
        { id: 'mon', name: 'Monitoring server', hosts: ['mon'], state: 'InUse' },
    ],
    dataStores: [
        { id: 'db', name: 'TMS database', hosts: ['dbhost'], state: 'InUse' },
        { id: 'history', name: 'Temperature history', hosts: ['mon'], state: 'InUse' },
        { id: 'archive', name: 'Archive', hosts: [], state: 'InUse' },
    ],
    devices: [
        { id: 'scale', name: 'Pallet scale', segments: ['ot'], state: 'InUse' },
        { id: 'loose', name: 'Loose sensor', segments: [], state: 'InUse' },
    ],
    hosts: [
        { id: 'app', name: 'tms-app-01', segments: ['srv'], state: 'InUse' },
        { id: 'dbhost', name: 'tms-db-01', segments: ['srv'], state: 'InUse' },
        { id: 'k8s', name: 'driver-app-k8s', segments: ['vpc'], state: 'InUse' },
        { id: 'saas', name: 'webfleet-eu', segments: [], state: 'InUse' },
        { id: 'mon', name: 'mon-01', segments: ['srv', 'mgmt'], state: 'InUse' },
    ],
    segments: [
        { id: 'srv', name: 'HAM-SRV', zone: 'server', state: 'Active' },
        { id: 'mgmt', name: 'HAM-MGMT', zone: 'management', state: 'Active' },
        { id: 'ot', name: 'HAM-2-OT', zone: 'otz', state: 'Active' },
        { id: 'vpc', name: 'AWS-VPC', zone: 'cloud', state: 'Active' },
    ],
    zones: [
        { id: 'server', name: 'Server', trust: 'High' },
        { id: 'management', name: 'Management', trust: 'VeryHigh' },
        { id: 'otz', name: 'OT', trust: 'High' },
        { id: 'cloud', name: 'Cloud', trust: 'Medium' },
    ],
});

describe('the network plan derived from the interfaces', () => {
    it('follows an interface to the hosts its ends run on, their segments and zones', () => {
        const plan = networkPlan(
            input([
                flow('Driver app to TMS', { fromApplication: 'driver', toApplication: 'tms' }),
                flow('TMS to its database', { fromApplication: 'tms', toDataStore: 'db' }),
                flow('Scale to TMS', { fromDevice: 'scale', toApplication: 'tms' }),
            ]),
        );
        expect(plan.flows.map((f) => [f.name, f.reach, f.crossings, f.intoHigherTrust])).toEqual([
            ['Driver app to TMS', 'crosses', [['cloud', 'server']], true],
            ['Scale to TMS', 'crosses', [['otz', 'server']], false],
            ['TMS to its database', 'within-zone', [], false],
        ]);
        expect(plan.matrix.get(cell('cloud', 'server'))).toBe(1);
        expect(plan.matrix.get(cell('server', 'server'))).toBe(1);
        // the matrix's zones, highest trust first: only the zones a flow names
        expect(plan.zones.map((z) => z.name)).toEqual(['OT', 'Server', 'Cloud']);
    });

    it('counts each zone of a host in several segments, and nothing for two ends on the same host', () => {
        const plan = networkPlan(
            input([
                flow('Scale to monitoring', { fromDevice: 'scale', toApplication: 'mon' }),
                flow('Monitoring to history', { fromApplication: 'mon', toDataStore: 'history' }),
            ]),
        );
        const scale = plan.flows.find((f) => f.name === 'Scale to monitoring');
        expect(scale?.crossings).toEqual([
            ['otz', 'management'],
            ['otz', 'server'],
        ]);
        expect(scale?.intoHigherTrust).toBe(true);
        const local = plan.flows.find((f) => f.name === 'Monitoring to history');
        expect([local?.reach, local?.crossings]).toEqual(['same-host', []]);
        expect(plan.matrix.get(cell('management', 'management'))).toBeUndefined();
    });

    it('puts an external system outside, leaves manual interfaces out and names what it can not place', () => {
        const plan = networkPlan(
            input([
                flow('Customer portal to TMS', { fromExternal: 'Customer portal', toApplication: 'tms' }),
                flow('Telematics to TMS', { fromApplication: 'portal', toApplication: 'tms' }),
                flow('Driver app to archive', { fromApplication: 'driver', toDataStore: 'archive' }),
                flow('Loose sensor to monitoring', { fromDevice: 'loose', toApplication: 'mon' }),
                flow('Reports by e-mail', { fromApplication: 'mon', toExternal: 'Quality team' }, 'Email'),
            ]),
        );
        expect(plan.flows.map((f) => [f.name, f.crossings])).toEqual([
            ['Customer portal to TMS', [[outside, 'server']]],
        ]);
        expect(plan.flows[0]?.intoHigherTrust).toBe(true);
        expect(plan.unplaced.map((u) => [u.name, u.end, u.reason])).toEqual([
            ['Driver app to archive', 'Archive', 'no-host'],
            ['Loose sensor to monitoring', 'Loose sensor', 'device-without-segment'],
            ['Telematics to TMS', 'webfleet-eu', 'host-without-segment'],
        ]);
        expect(plan.manual).toBe(1);
        expect(plan.zones.at(-1)?.id).toBe(outside);
    });
});
