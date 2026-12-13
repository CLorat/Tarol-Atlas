import { describe, expect, it } from 'vitest';
import {
    clientNetwork,
    component,
    device,
    deviceConnection,
    framework,
    haGroup,
    host,
    hostId,
    segment,
    site,
    siteConnection,
    system,
} from './fixture';
import { deviceRows, haGroupRows, whenDown } from './devices';
import type { Snapshot } from './landscape';

const today = '2026-12-13';
const empty: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    systems: [],
    components: [],
    frameworks: [
        {
            ...framework('fortios', 'FortiOS', [
                ['7.0', '2024-09-30'],
                ['7.4', '2028-03-31'],
            ]),
            category: 'OperatingSystem',
        },
    ],
    interfaces: [],
    links: [],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [],
    sites: [site('fra'), site('ham')],
    siteConnections: [],
    segments: [segment('dmz', 'Dmz', { name: 'DMZ' }), segment('app', 'Internal', { name: 'App' })],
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
};

describe('network devices', () => {
    const s: Snapshot = {
        ...empty,
        deviceConnections: [],
        wirelessNetworks: [],
        haGroups: [haGroup('fw-fra')],
        networkDevices: [
            device('fw-fra-1', 'Firewall', {
                operatingSystem: 'fortios',
                osVersion: '7.4',
                haGroup: 'fw-fra',
                haRole: 'Active',
                separates: ['dmz', 'app'],
                siteName: 'fra',
                patchWindowName: 'A',
            }),
            device('fw-ham-1', 'Firewall', { operatingSystem: 'fortios', osVersion: '7.0' }),
            device('sw-1', 'CoreSwitch'),
        ],
        siteConnections: [
            siteConnection('vpn', 'ham', 'fra', { siteDevice: 'fw-ham-1', peerDevice: 'fw-fra-1' }),
            siteConnection('old', 'ham', 'fra', { siteDevice: 'fw-ham-1', state: 'Ended' }),
        ],
        clientNetworks: [clientNetwork('admins', 'Internal', true, {}, { gatewayDevice: 'fw-fra-1' })],
    };
    const rows = new Map(deviceRows(s, today).map((r) => [r.id, r]));

    it("shows its operating system's support, as a host's", () => {
        expect(rows.get('fw-fra-1')).toMatchObject({
            os: 'FortiOS 7.4',
            support: 'supported',
            endOfSupport: '2028-03-31',
        });
        expect(rows.get('fw-ham-1')).toMatchObject({ os: 'FortiOS 7.0', support: 'ended' });
        expect(rows.get('sw-1')).toMatchObject({ os: '', support: null });
    });

    it('shows its HA group and role, the segments it separates and what ends on it', () => {
        expect(rows.get('fw-fra-1')).toMatchObject({
            haGroup: 'fw-fra',
            haMode: 'ActivePassive',
            haRole: 'Active',
            separates: ['App', 'DMZ'],
            endsHere: ['admins', 'vpn'],
        });
        // an ended connection ends nowhere
        expect(rows.get('fw-ham-1')?.endsHere).toEqual(['vpn']);
    });
});

describe('HA groups', () => {
    const member = (id: string, group: string, window: string, siteName: string, more = {}) =>
        device(id, 'Firewall', { haGroup: group, patchWindowName: window, siteName, ...more });
    const s: Snapshot = {
        ...empty,
        deviceConnections: [],
        wirelessNetworks: [],
        haGroups: [haGroup('same'), haGroup('apart'), haGroup('alone'), haGroup('gone-member')],
        networkDevices: [
            member('a1', 'same', 'A', 'fra', { haRole: 'Active' }),
            member('a2', 'same', 'A', 'fra', { haRole: 'Passive' }),
            member('b1', 'apart', 'A', 'fra'),
            member('b2', 'apart', 'B', 'ham'),
            member('c1', 'alone', 'A', 'fra'),
            member('d1', 'gone-member', 'A', 'fra'),
            member('d2', 'gone-member', 'B', 'fra', { state: 'Decommissioned' }),
        ],
    };
    const rows = new Map(haGroupRows(s).map((r) => [r.id, r]));

    it('says whether its members share a patch window or a site: a column, not a finding', () => {
        expect(rows.get('same')).toMatchObject({ sharesWindow: true, sharesSite: true, patchWindows: ['A'] });
        expect(rows.get('same')?.members).toEqual([
            { name: 'a1', role: 'Active' },
            { name: 'a2', role: 'Passive' },
        ]);
        expect(rows.get('apart')).toMatchObject({ sharesWindow: false, sharesSite: false, sites: ['fra', 'ham'] });
        // one member shares nothing with anyone, and a decommissioned member is no member
        expect(rows.get('alone')).toMatchObject({ sharesWindow: false, sharesSite: false });
        expect(rows.get('gone-member')).toMatchObject({ sharesWindow: false, sharesSite: false });
    });
});

describe('what loses connectivity when a device fails (D-40)', () => {
    // two cores and two firewalls; acc-1 hangs on both cores, acc-2 on core-1 only, acc-3 on acc-2 (a daisy chain)
    const on = (h: ReturnType<typeof host>, sw: string): ReturnType<typeof host> => ({ ...h, connectedTo: sw });
    const s: Snapshot = {
        ...empty,
        systems: [system('wms', 'Warehouse'), system('shop', 'Webshop')],
        components: [
            { ...component('gw', 'wms', 'Service'), host: hostId('h2') },
            { ...component('api', 'shop', 'Service'), host: hostId('h1') },
            { ...component('old', 'shop', 'Service', [], 'Decommissioned'), host: hostId('h3') },
        ],
        networkDevices: [
            device('core-1', 'CoreSwitch'),
            device('core-2', 'CoreSwitch'),
            device('fw-1', 'Firewall'),
            device('acc-1', 'AccessSwitch'),
            device('acc-2', 'AccessSwitch'),
            device('acc-3', 'AccessSwitch'),
            device('acc-gone', 'AccessSwitch', { state: 'Decommissioned' }),
            device('acc-lone', 'AccessSwitch'),
            device('acc-4', 'AccessSwitch'),
            // connected to nothing: cut off already, never lost through a failure
            device('wlc-1', 'WirelessController'),
            device('acc-island', 'AccessSwitch'),
        ],
        deviceConnections: [
            deviceConnection('core-1', 'core-2', 'StackLink'),
            deviceConnection('fw-1', 'core-2'),
            deviceConnection('acc-1', 'core-1', 'PortChannel', { redundant: true }),
            deviceConnection('acc-1', 'core-2', 'PortChannel', { redundant: true }),
            deviceConnection('acc-2', 'core-1'),
            deviceConnection('acc-3', 'acc-2'),
            // and acc-4 hangs off acc-2, the connection written from acc-2's side
            deviceConnection('acc-2', 'acc-4', 'StackLink'),
            // drawn from the core's side: the lone switch has no uplink of its own
            deviceConnection('core-2', 'acc-lone', 'HaSync'),
            deviceConnection('acc-2', 'core-2', 'Uplink', { state: 'Removed' }),
            // an access switch on a wireless controller, neither on a core
            deviceConnection('acc-island', 'wlc-1'),
        ],
        hosts: [
            on(host('h1'), 'acc-1'),
            on(host('h2'), 'acc-3'),
            on(host('h3'), 'acc-2'),
            on(host('h4', null, 'Decommissioned'), 'acc-2'),
        ],
    };

    it('cuts off what reaches no firewall or core switch without it, and the hosts and systems on it', () => {
        expect(whenDown(s, 'core-1')).toMatchObject({
            devices: ['acc-2', 'acc-3', 'acc-4'],
            hosts: ['h2', 'h3'],
            components: ['Warehouse/gw'],
            systems: ['Warehouse'],
        });
        // acc-1 has a second path (only the lone switch hangs on core-2 alone); the firewall cuts nothing off
        expect(whenDown(s, 'core-2')).toMatchObject({ devices: ['acc-lone'], hosts: [] });
        expect(whenDown(s, 'fw-1')).toMatchObject({ devices: [], hosts: [] });
        expect(whenDown(s, 'wlc-1')).toMatchObject({ devices: [], hosts: [] });
    });

    it("cuts off an access switch's own hosts", () => {
        expect(whenDown(s, 'acc-1')).toMatchObject({ devices: [], hosts: ['h1'], systems: ['Webshop'] });
        expect(whenDown(s, 'acc-2')).toMatchObject({ devices: ['acc-3', 'acc-4'], hosts: ['h2', 'h3'] });
    });

    it('names the devices each uplinks to, and the access switches on a single uplink', () => {
        const rows = new Map(deviceRows(s, today).map((r) => [r.id, r]));
        expect(rows.get('acc-1')).toMatchObject({ uplinks: ['core-1', 'core-2'], singleUplink: false });
        // a removed connection is no path
        expect(rows.get('acc-2')).toMatchObject({ uplinks: ['core-1'], singleUplink: true });
        // a core switch is no access switch, and a stack link is no uplink
        expect(rows.get('core-1')).toMatchObject({ uplinks: [], singleUplink: false });
        // no uplink at all is not a single one
        expect(rows.get('acc-lone')).toMatchObject({ uplinks: [], singleUplink: false });
        expect(rows.get('core-1')?.outage.hosts).toEqual(['h2', 'h3']);
    });
});
