import { describe, expect, it } from 'vitest';
import { clientNetwork, device, framework, haGroup, segment, site, siteConnection } from './fixture';
import { deviceRows, haGroupRows } from './devices';
import type { Snapshot } from './landscape';

const today = '2026-12-13';
const empty: Snapshot = {
    teams: [],
    people: [],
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
    haGroups: [],
    retentions: [],
};

describe('network devices', () => {
    const s: Snapshot = {
        ...empty,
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
