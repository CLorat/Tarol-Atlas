import { describe, expect, it } from 'vitest';
import { networkTopology, sitesWithLinks, type NetworkGraphInput } from './networkgraph';
import { reach } from './graph/scene';

const t = (key: string, params?: Readonly<Record<string, string | number>>): string =>
    params ? `${key} ${JSON.stringify(params)}` : key;
type L = NetworkGraphInput['links'][number];
const link = (
    id: string,
    from: string,
    fromPort: string,
    to: Partial<Pick<L, 'toEquipment' | 'toHost'>>,
    toPort: string,
    purpose: L['purpose'],
    mode: L['mode'] = 'Trunk',
    segments: string[] = ['srv', 'mgmt'],
): L => ({
    id,
    name: id,
    fromEquipment: from,
    fromPort,
    toEquipment: to.toEquipment ?? null,
    toHost: to.toHost ?? null,
    toDevice: null,
    toPort,
    speed: 'Gbit10',
    mode,
    segments,
    purpose,
    redundantWith: null,
    state: 'Active',
});
const eq = (id: string, kind: NetworkGraphInput['equipment'][number]['kind'], space = 'rack') => ({
    id,
    name: id,
    kind,
    model: null,
    space,
    state: 'InUse' as const,
});

// the seed's server room: a firewall, two core switches as peers, two servers and a UPS on edge ports, a WAN link and a VPN
const input = (): NetworkGraphInput => ({
    links: [
        link('up1', 'sw1', 'Te1/0/48', { toEquipment: 'fw' }, 'port1', 'Uplink'),
        link('up2', 'sw2', 'Te1/0/48', { toEquipment: 'fw' }, 'port2', 'Uplink'),
        link('peer', 'sw1', 'Fo1/1/1', { toEquipment: 'sw2' }, 'Fo1/1/1', 'Peer'),
        link('e1', 'sw1', 'Te1/0/1', { toHost: 'esx1' }, 'vmnic0', 'Edge'),
        link('e2', 'sw2', 'Te1/0/1', { toHost: 'esx1' }, 'vmnic1', 'Edge'),
        link('ups', 'sw1', 'Gi1/0/10', { toEquipment: 'ups' }, 'mgmt', 'Edge', 'Access', ['mgmt']),
        { ...link('away', 'sw9', 'Gi1', { toHost: 'esx1' }, 'nic', 'Edge'), fromEquipment: 'sw9' },
    ],
    equipment: [
        eq('fw', 'Firewall'),
        eq('sw1', 'Switch'),
        eq('sw2', 'Switch'),
        eq('ups', 'Ups'),
        eq('sw9', 'Switch', 'elsewhere'),
    ],
    hosts: [{ id: 'esx1', name: 'esx1', kind: 'Physical', space: 'rack' }],
    devices: [],
    segments: [
        { id: 'srv', name: 'SRV', vlan: 20 },
        { id: 'mgmt', name: 'MGMT', vlan: 10 },
    ],
    spaces: [
        { id: 'rack', name: 'Rack', site: 'HAM' },
        { id: 'elsewhere', name: 'Rack', site: 'BRE' },
    ],
    sites: [
        { id: 'HAM', name: 'HAM' },
        { id: 'BRE', name: 'BRE' },
    ],
    wans: [
        {
            id: 'w1',
            name: 'fibre',
            site: 'HAM',
            kind: 'Fibre',
            bandwidth: 1000,
            router: 'fw',
            redundantWith: null,
            state: 'Active',
            providerName: 'Elbe',
        },
        {
            id: 'w2',
            name: 'lte',
            site: 'HAM',
            kind: 'Mobile',
            bandwidth: 150,
            router: 'fw',
            redundantWith: null,
            state: 'Active',
            providerName: 'Nordfunk',
        },
    ],
    vpns: [
        {
            id: 'v1',
            name: 'tunnel',
            kind: 'SiteToSite',
            gateway: 'fw',
            mfa: false,
            state: 'Active',
            peerVendorName: 'AWS',
        },
    ],
});

describe('the topology of a site', () => {
    const scene = networkTopology(input(), 'HAM', t);
    const node = (id: string) => scene.nodes.find((n) => n.id === id)!;
    const pin = (id: string, p: string) => node(id).pins.find((q) => q.id === p)!;

    it('shows only the site’s links, the site with most links offered first', () => {
        expect(scene.nodes.some((n) => n.id === 'sw9')).toBe(false);
        expect(sitesWithLinks(input()).map((s) => s.name)).toEqual(['HAM', 'BRE']);
    });
    it('puts the firewall on top, the switches below it, peers on one tier, what hangs off an edge port below that', () => {
        expect(node('fw').y).toBeLessThan(node('sw1').y);
        expect(node('sw1').y).toBe(node('sw2').y);
        expect(node('esx1').y).toBeGreaterThan(node('sw1').y);
        expect(node('ups').y).toBe(node('esx1').y);
    });
    it('puts each port on the edge it faces: up to what it hangs off, down to what hangs off it, sideways to its partner', () => {
        expect(pin('sw1', 'Te1/0/48').side).toBe('top');
        expect(pin('fw', 'port1').side).toBe('bottom');
        expect(pin('sw1', 'Te1/0/1').side).toBe('bottom');
        expect(pin('esx1', 'vmnic0').side).toBe('top');
        expect(pin('sw1', 'Fo1/1/1').side).toBe('right');
        expect(pin('sw2', 'Fo1/1/1').side).toBe('left');
    });
    it('spaces the ports on an edge wide enough for a label between them, and keeps the name clear of the top ports', () => {
        const bottom = node('sw1')
            .pins.filter((q) => q.side === 'bottom')
            .map((q) => q.at)
            .sort((a, b) => a - b);
        for (let i = 1; i < bottom.length; i++) expect(bottom[i]! - bottom[i - 1]!).toBeGreaterThanOrEqual(90);
        expect(node('sw1').padTop).toBeGreaterThan(0);
    });
    it('labels a link with its speed near its lower end, an access link also with its VLAN, a trunk not with its list', () => {
        const trunk = scene.edges.find((e) => e.id === 'link:e1')!;
        expect(trunk.label).toBe('enum.LinkSpeed.Gbit10');
        expect(trunk.labelAt).toBeGreaterThan(0.7);
        expect(scene.edges.find((e) => e.id === 'link:ups')!.label).toBe('enum.LinkSpeed.Gbit10 · MGMT (10)');
        expect(trunk.details?.rows).toContainEqual(['graph.net.vlans', 'SRV (20), MGMT (10)']);
    });
    it('puts the WAN providers and VPN peers in their ports’ order above them, so no two lines to the outside cross', () => {
        const outside = ['wan:w1', 'wan:w2', 'vpn:v1'].sort((a, b) => pin('fw', a).at - pin('fw', b).at);
        const xs = outside.map((id) => node(id).x);
        expect([...xs].sort((a, b) => a - b)).toEqual(xs);
        expect(node('wan:w1').y).toBeLessThan(node('fw').y);
    });
    it('runs every link from its upper end down, so picking a server lights up its way to the outside', () => {
        const lit = reach(scene, 'esx1');
        for (const id of ['sw1', 'sw2', 'fw', 'wan:w1', 'vpn:v1']) expect(lit.nodes.has(id)).toBe(true);
        expect(lit.nodes.has('ups')).toBe(false);
    });
});
