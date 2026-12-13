import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import {
    clientNetwork,
    component,
    device,
    deviceConnection,
    host,
    hostId,
    link,
    offered,
    segment,
    site,
    system,
    wireless,
} from '../fixture';
import type { Snapshot } from '../landscape';
import { layOut } from './elk-layout';
import { networkGraph, NO_SEGMENT } from './network-graph';

const on = (c: ReturnType<typeof component>, h: string): ReturnType<typeof component> => ({ ...c, host: hostId(h) });
const inside = (h: ReturnType<typeof host>, x: string | null): ReturnType<typeof host> => ({ ...h, segment: x });
// web (DMZ) → api (internal) → db (restricted); a batch job beside the api; a cache in another internal segment; a scanner
// in no segment calls the api
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    systems: [system('shop', 'Webshop')],
    components: [
        on(component('web', 'shop', 'Webapp'), 'web-01'),
        on(component('api', 'shop', 'Service'), 'app-01'),
        on(component('batch', 'shop', 'Service'), 'app-01'),
        on(component('db', 'shop', 'Database'), 'db-01'),
        on(component('scan', 'shop', 'Service'), 'scan-01'),
        on(component('cache', 'shop', 'Service'), 'app-02'),
        on(component('old', 'shop', 'Service', [], 'Decommissioned'), 'web-01'),
    ],
    frameworks: [],
    interfaces: [offered('api'), offered('db', 'sql')],
    links: [
        link('web', 'api', 'Calls'),
        link('api', 'db', 'Reads', 'Active', 'sql'),
        link('batch', 'db', 'Writes', 'Active', 'sql'),
        link('db', 'web', 'Calls'),
        link('batch', 'api', 'Calls'),
        link('scan', 'api', 'Calls'),
        link('old', 'api', 'Calls'),
        link('api', 'cache', 'Calls'),
    ],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [
        inside(host('web-01'), 'dmz'),
        inside(host('app-01'), 'app'),
        inside(host('db-01'), 'data'),
        inside(host('scan-01'), null),
        inside(host('app-02'), 'app2'),
        inside(host('gone-01', null, 'Decommissioned'), 'dmz'),
    ],
    sites: [],
    siteConnections: [],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    notes: [],
    backups: [],
    regimes: [],
    networkDevices: [],
    deviceConnections: [],
    wirelessNetworks: [],
    haGroups: [],
    devices: [],
    subsystems: [],
    retentions: [],
    segments: [
        segment('data', 'Restricted', { vlan: 130 }),
        segment('app', 'Internal'),
        segment('dmz', 'Dmz', { cidrs: ['10.10.110.0/24'] }),
        segment('old', 'Untrusted', { state: 'Retired' }),
        segment('empty', 'Internal'),
        segment('app2', 'Internal'),
    ],
};

describe('the network view', () => {
    const g = networkGraph(snapshot);

    it('draws the active segments lowest trust first, each with its active hosts, and the hosts in none apart', () => {
        expect(g.systems.map((x) => [x.id, x.components.map((h) => h.id)])).toEqual([
            ['dmz', ['web-01']],
            ['app', ['app-01']],
            ['app2', ['app-02']],
            ['empty', []],
            ['data', ['db-01']],
            [NO_SEGMENT, ['scan-01']],
        ]);
        expect(g.systems.find((x) => x.id === 'app')?.components[0]?.components).toEqual([
            'Webshop/api',
            'Webshop/batch',
        ]);
    });

    it('draws one arrow per pair of hosts, and marks the arrows into higher trust', () => {
        expect(g.arrows.map((a) => [a.id, a.links.length, a.crossing])).toEqual([
            ['app-01>app-02', 1, 'level'],
            ['app-01>db-01', 2, 'up'],
            ['db-01>web-01', 1, 'down'],
            ['scan-01>app-01', 1, 'level'],
            ['web-01>app-01', 1, 'up'],
        ]);
    });

    it('lays out with ELK', async () => {
        const p = await layOut(g, new ELK());
        expect(p.boxes.get('dmz')).toBeDefined();
        expect(p.boxes.get('db-01')).toBeDefined();
        expect(p.paths.get('web-01>app-01')).toMatch(/^M/);
    });
});

describe('client networks in the network view', () => {
    const g = networkGraph({
        ...snapshot,
        clientNetworks: [
            clientNetwork('admins', 'Internal', true, { segments: ['data', 'app'] }),
            clientNetwork('partner', 'Untrusted', false, { systems: ['shop'] }),
            clientNetwork('gone', 'Untrusted', false, { segments: ['data'] }, { state: 'Retired' }),
        ],
    });

    it('draws each active client network first, an area with one box for its clients', () => {
        expect(
            g.systems.slice(0, 2).map((x) => [x.id, x.remote, x.components.map((c) => [c.id, c.kind, c.mfa])]),
        ).toEqual([
            ['clients:partner', true, [['partner', null, false]]],
            ['clients:admins', true, [['admins', null, true]]],
        ]);
    });

    it('draws an arrow to each segment it may reach, and to the hosts of each system, marked into higher trust', () => {
        const from = (n: string) => g.arrows.filter((a) => a.source === n).map((a) => [a.target, a.crossing]);
        expect(from('admins')).toEqual([
            ['app', 'level'],
            ['data', 'up'],
        ]);
        // the webshop runs on every host but the cache's
        expect(from('partner').map(([h]) => h)).toEqual(['app-01', 'app-02', 'db-01', 'scan-01', 'web-01']);
        expect(from('partner').every(([, c]) => c === 'up' || c === 'level')).toBe(true);
    });

    it('lays out with ELK, the arrows to a segment ending at its area', async () => {
        const p = await layOut(g, new ELK());
        expect(p.boxes.get('clients:admins')).toBeDefined();
        expect(p.paths.get('admins>data')).toMatch(/^M/);
    });
});

describe('wireless networks in the network view (D-41)', () => {
    const g = networkGraph({
        ...snapshot,
        segments: [...snapshot.segments, segment('wlan', 'Untrusted', { name: 'WLAN' })],
        wirelessNetworks: [
            wireless('Corp', 'Wpa3Enterprise', 'wlan', { segments: ['data'] }, { trust: 'Untrusted' }),
            wireless('Lab', 'Wpa2Personal', 'app', { systems: ['shop'] }),
            wireless('Old', 'Wpa2Personal', 'wlan', { segments: ['data'] }, { state: 'Retired' }),
        ],
    });

    it('draws each active one as a box in the segment its clients drop into', () => {
        const boxes = (x: string) =>
            g.systems.find((c) => c.id === x)?.components.map((c) => [c.id, c.name, c.wireless]);
        expect(boxes('wlan')).toEqual([['Corp', 'Wi-Fi Corp', 'Wpa3Enterprise']]);
        expect(boxes('app')?.[0]).toEqual(['Lab', 'Wi-Fi Lab', 'Wpa2Personal']);
        expect(g.systems.some((c) => c.components.some((h) => h.id === 'Old'))).toBe(false);
    });

    it('draws an arrow to what it may reach, as a client network does', () => {
        const from = (n: string) => g.arrows.filter((a) => a.source === n).map((a) => [a.target, a.crossing]);
        expect(from('Corp')).toEqual([['data', 'up']]);
        expect(from('Lab').map(([h]) => h)).toEqual(['app-01', 'app-02', 'db-01', 'scan-01', 'web-01']);
        expect(from('Old')).toEqual([]);
    });
});

describe('exposure in the network view', () => {
    it('marks a host with its widest exposure: an active interface of an active component on it (D-27)', () => {
        const g = networkGraph({
            ...snapshot,
            interfaces: [
                { ...offered('api'), exposure: 'Partners' },
                { ...offered('batch', 'api'), exposure: 'Internet' },
                { ...offered('db', 'sql'), exposure: 'Internet', state: 'Removed' },
                { ...offered('web'), exposure: 'Internal' },
            ],
        });
        const hosts = new Map(g.systems.flatMap((x) => x.components.map((h) => [h.id, h.exposed])));
        expect(hosts.get('app-01')).toBe('Internet');
        expect(hosts.get('db-01')).toBeUndefined();
        expect(hosts.get('web-01')).toBeUndefined();
    });
});

describe('network devices in the network view (D-38 … D-40)', () => {
    const s: Snapshot = {
        ...snapshot,
        sites: [site('fra', 'DataCentre', { name: 'Frankfurt DC' })],
        networkDevices: [
            device('core-1', 'CoreSwitch', { site: 'fra' }),
            device('acc-1', 'AccessSwitch', { site: 'fra' }),
            device('fw-1', 'Firewall', { site: 'fra', separates: ['dmz', 'app', 'old'] }),
            device('gone', 'AccessSwitch', { site: 'fra', state: 'Decommissioned' }),
        ],
        deviceConnections: [deviceConnection('acc-1', 'core-1', 'PortChannel'), deviceConnection('fw-1', 'core-1')],
        hosts: snapshot.hosts.map((h) => (h.id === 'web-01' ? { ...h, connectedTo: 'acc-1' } : h)),
    };

    it('leaves them out unless asked', () => {
        expect(networkGraph(s).systems.some((x) => x.devices)).toBe(false);
    });

    it("draws a site's active devices as an area, their connections with the core in the middle, a firewall's segments and a host's switch", () => {
        const g = networkGraph(s, undefined, { devices: true });
        const area = g.systems.find((x) => x.devices);
        expect(area).toMatchObject({ id: 'devices:fra', name: 'Frankfurt DC' });
        expect(area?.components.map((d) => [d.id, d.device])).toEqual([
            ['acc-1', 'AccessSwitch'],
            ['core-1', 'CoreSwitch'],
            ['fw-1', 'Firewall'],
        ]);
        const wires = g.arrows.filter((a) => a.wire).map((a) => [a.source, a.target, a.wire]);
        expect(wires).toEqual(
            expect.arrayContaining([
                ['acc-1', 'core-1', 'PortChannel'],
                // the firewall's uplink, drawn from the core
                ['core-1', 'fw-1', 'Uplink'],
                ['fw-1', 'dmz', 'separates'],
                ['fw-1', 'app', 'separates'],
                ['web-01', 'acc-1', 'attached'],
            ]),
        );
        // a retired segment isn't drawn, so no arrow goes to it
        expect(wires.some(([, target]) => target === 'old')).toBe(false);
        expect(wires).toHaveLength(5);
    });
});
