import { describe, expect, it } from 'vitest';
import { topology, type TopologyInput } from './topology';

type Link = TopologyInput['links'][number];
const link = (id: string, from: string, to: Partial<Link>, extra: Partial<Link> = {}): Link => ({
    id,
    name: id,
    fromEquipment: from,
    fromPort: null,
    toEquipment: null,
    toHost: null,
    toDevice: null,
    toPort: null,
    speed: null,
    mode: 'Trunk',
    segments: [],
    purpose: 'Edge',
    redundantWith: null,
    state: 'Active',
    ...to,
    ...extra,
});

const input = (links: Link[]): TopologyInput => ({
    links,
    equipment: [
        { id: 'sw1', name: 'ham-core-sw-01', kind: 'Switch', space: 'rack1', state: 'InUse' },
        { id: 'sw2', name: 'ham-core-sw-02', kind: 'Switch', space: 'rack2', state: 'InUse' },
        { id: 'fw', name: 'ham-fw-01', kind: 'Firewall', space: 'rack2', state: 'InUse' },
        { id: 'ups', name: 'ham-ups-01', kind: 'Ups', space: 'rack1', state: 'InUse' },
        { id: 'edge', name: 'bre-sw-01', kind: 'Switch', space: null, state: 'InUse' },
        { id: 'old', name: 'ham-old-sw', kind: 'Switch', space: 'rack1', state: 'Retired' },
    ],
    hosts: [{ id: 'esx1', name: 'ham-esx-01' }],
    devices: [{ id: 'scale', name: 'Pallet scale' }],
    segments: [
        { id: 'srv', name: 'HAM-SRV', vlan: 20 },
        { id: 'vpc', name: 'AWS-VPC', vlan: null },
    ],
    spaces: [
        { id: 'rack1', site: 'ham' },
        { id: 'rack2', site: 'ham' },
    ],
    sites: [{ id: 'ham', name: 'HAM' }],
});

describe('the topology per site', () => {
    it('groups network equipment in use by the site of its space, equipment in no space last', () => {
        const sites = topology(input([]));
        expect(sites.map((s) => s.site?.name ?? null)).toEqual(['HAM', null]);
        // the UPS is no network equipment and starts no link; the retired switch is left out
        expect(sites[0]?.nodes.map((n) => n.name)).toEqual(['ham-core-sw-01', 'ham-core-sw-02', 'ham-fw-01']);
        expect(sites[1]?.nodes.map((n) => n.name)).toEqual(['bre-sw-01']);
    });

    it('sorts each link by its direction and purpose into uplinks, partners and what hangs off it', () => {
        const sites = topology(
            input([
                link('host', 'sw1', { toHost: 'esx1' }, { fromPort: 'Te1/0/1', toPort: 'vmnic0', segments: ['srv'] }),
                link('up', 'sw1', { toEquipment: 'fw' }, { purpose: 'Uplink', fromPort: 'Te1/0/48' }),
                link('peer', 'sw1', { toEquipment: 'sw2' }, { purpose: 'Peer' }),
                link('gone', 'sw1', { toDevice: 'scale' }, { state: 'Removed' }),
            ]),
        );
        const node = (name: string) => sites[0]?.nodes.find((n) => n.name === name);
        expect(node('ham-core-sw-01')?.connected.map((p) => [p.port, p.other.name, p.otherPort, p.vlans])).toEqual([
            ['Te1/0/1', 'ham-esx-01', 'vmnic0', ['HAM-SRV (20)']],
        ]);
        expect(node('ham-core-sw-01')?.uplinks.map((p) => p.other.name)).toEqual(['ham-fw-01']);
        expect(node('ham-core-sw-01')?.peers.map((p) => p.other.name)).toEqual(['ham-core-sw-02']);
        // seen from the other end: the firewall serves the switch's uplink, the partner sees the peer link
        expect(node('ham-fw-01')?.connected.map((p) => [p.other.name, p.otherPort])).toEqual([
            ['ham-core-sw-01', 'Te1/0/48'],
        ]);
        expect(node('ham-core-sw-02')?.peers.map((p) => p.other.name)).toEqual(['ham-core-sw-01']);
        expect(node('ham-core-sw-02')?.connected).toEqual([]);
    });

    it('marks both links of a redundant pair, and a switch an edge port serves hangs off it', () => {
        const sites = topology(
            input([
                link('a', 'sw1', { toHost: 'esx1' }, { redundantWith: 'b' }),
                link('b', 'sw2', { toHost: 'esx1' }),
                link('c', 'sw1', { toEquipment: 'edge' }, { segments: ['vpc'] }),
            ]),
        );
        const ham = sites[0]?.nodes ?? [];
        expect(ham.flatMap((n) => n.connected.map((p) => [p.linkName, p.redundant]))).toEqual([
            ['c', false],
            ['a', true],
            ['b', true],
        ]);
        expect(sites[1]?.nodes[0]?.uplinks.map((p) => [p.other.name, p.vlans])).toEqual([
            ['ham-core-sw-01', ['AWS-VPC']],
        ]);
    });
});
