import { describe, expect, it } from 'vitest';
import {
    clientNetwork,
    component,
    device,
    haGroup,
    host,
    hostId,
    link,
    offered,
    segment,
    system,
    wireless,
} from './fixture';
import type { Snapshot } from './landscape';
import { openingRows } from './openings';

const on = (c: ReturnType<typeof component>, h: string): ReturnType<typeof component> => ({ ...c, host: hostId(h) });
const inside = (h: ReturnType<typeof host>, x: string): ReturnType<typeof host> => ({ ...h, segment: x });
// web (DMZ) calls api and batch on one application host; api and batch read the database; the api calls a SaaS on no host;
// a cache on the web host is called by the web on the same host
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    systems: [system('shop', 'Webshop'), system('pay', 'Payments')],
    components: [
        on(component('web', 'shop', 'Webapp'), 'web-01'),
        on(component('cache', 'shop', 'Service'), 'web-01'),
        on(component('api', 'shop', 'Service'), 'app-01'),
        on(component('batch', 'shop', 'Service'), 'app-01'),
        on(component('db', 'shop', 'Database'), 'db-01'),
        component('saas', 'pay', 'External'),
        on(component('tool', 'pay', 'Service'), 'tmp-01'),
        on(component('old', 'shop', 'Service', [], 'Decommissioned'), 'web-01'),
    ],
    frameworks: [],
    interfaces: [
        offered('api'),
        offered('batch'),
        { ...offered('db', 'sql'), protocol: 'PostgreSQL', port: 5432 },
        offered('saas'),
        offered('cache'),
        { ...offered('db', 'admin'), state: 'Removed' },
    ],
    links: [
        link('web', 'api', 'Calls'),
        link('web', 'batch', 'Calls'),
        link('api', 'db', 'Reads', 'Active', 'sql'),
        link('batch', 'db', 'Writes', 'Active', 'sql'),
        link('api', 'saas', 'Calls'),
        link('tool', 'saas', 'Calls'),
        link('web', 'cache', 'Calls'),
        link('old', 'api', 'Calls'),
        link('batch', 'api', 'Calls', 'Removed'),
    ],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [
        inside(host('web-01'), 'dmz'),
        inside(host('app-01'), 'app'),
        inside(host('db-01'), 'data'),
        host('tmp-01'),
    ],
    sites: [],
    siteConnections: [],
    segments: [
        segment('dmz', 'Dmz', { name: 'DMZ', cidrs: ['10.10.110.0/24'] }),
        segment('app', 'Internal', { name: 'Application', cidrs: ['10.10.120.0/24'] }),
        segment('data', 'Restricted', { name: 'Database', cidrs: ['10.10.130.0/24'] }),
    ],
    clientNetworks: [
        clientNetwork('admins', 'Internal', true, { segments: ['data'] }, { name: 'Admins', pool: ['10.40.0.0/24'] }),
        clientNetwork('gone', 'Untrusted', false, { segments: ['data'] }, { state: 'Retired' }),
    ],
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

describe('required openings', () => {
    const rows = openingRows(snapshot);
    const find = (from: string, to: string, protocol = 'HTTPS') =>
        rows.find((r) => r.from === from && r.to === to && r.protocol === protocol);

    it('is one opening per pair of hosts and port, the links as its reason', () => {
        const toApp = find('web-01', 'app-01');
        expect(toApp).toMatchObject({
            sources: ['10.10.110.0/24'],
            destinations: ['10.10.120.0/24'],
            port: 443,
            transport: 'Tcp',
            firewall: 'yes',
            crossing: 'up',
        });
        expect(toApp?.reasons).toEqual(['Webshop/web → Webshop/api', 'Webshop/web → Webshop/batch']);
        expect(find('app-01', 'db-01', 'PostgreSQL')).toMatchObject({ port: 5432, firewall: 'yes', crossing: 'up' });
        expect(find('app-01', 'db-01', 'PostgreSQL')?.reasons).toHaveLength(2);
    });

    it('needs none on one host, and none for removed links or decommissioned components', () => {
        expect(find('web-01', 'web-01')).toBeUndefined();
        expect(rows.filter((r) => r.reasons.some((x) => x.includes('old')))).toEqual([]);
        expect(rows.filter((r) => r.from === 'app-01' && r.to === 'app-01')).toEqual([]);
    });

    it('takes a component on no host as its own endpoint, at no known segment', () => {
        expect(find('app-01', 'Payments/saas')).toMatchObject({
            firewall: 'unknown',
            crossing: null,
            destinations: [],
        });
        // both ends in no known segment: not known either, not "one segment"
        expect(find('tmp-01', 'Payments/saas')).toMatchObject({ firewall: 'unknown', crossing: null });
    });

    it("opens a client network's pool to every active interface it may reach", () => {
        const remote = rows.filter((r) => r.remote === 'Admins');
        expect(remote.map((r) => [r.from, r.to, r.protocol])).toEqual([['Admins', 'db-01', 'PostgreSQL']]);
        expect(remote[0]).toMatchObject({
            sources: ['10.40.0.0/24'],
            firewall: 'yes',
            crossing: 'up',
            reasons: ['remote access: Admins'],
        });
        expect(rows.some((r) => r.remote === 'gone')).toBe(false);
    });
});

describe('the firewalls an opening passes (D-38, D-39)', () => {
    // a pair separates the DMZ and the application segment; a single firewall guards the database; a switch separates nothing
    const s: Snapshot = {
        ...snapshot,
        deviceConnections: [],
        wirelessNetworks: [],
        haGroups: [haGroup('fw-pair', 'ActivePassive')],
        networkDevices: [
            device('fw-1', 'Firewall', { separates: ['dmz', 'app'], haGroup: 'fw-pair', haRole: 'Active' }),
            device('fw-2', 'Firewall', { separates: ['dmz', 'app'], haGroup: 'fw-pair', haRole: 'Passive' }),
            device('fw-db', 'Firewall', { separates: ['data'] }),
            device('fw-old', 'Firewall', { separates: ['dmz'], state: 'Decommissioned' }),
            device('sw-1', 'CoreSwitch', { separates: ['dmz'] }),
            device('vpn-gw', 'Firewall'),
        ],
        clientNetworks: [
            clientNetwork(
                'admins',
                'Internal',
                true,
                { segments: ['data'] },
                { name: 'Admins', gatewayDevice: 'vpn-gw' },
            ),
        ],
    };
    const rows = openingRows(s);
    const through = (from: string, to: string, protocol = 'HTTPS') =>
        rows.find((r) => r.from === from && r.to === to && r.protocol === protocol)?.through;

    it('names the HA group once for its members, and a firewall in no group by itself', () => {
        expect(through('web-01', 'app-01')).toEqual([
            { id: 'fw-pair', name: 'fw-pair', mode: 'ActivePassive', devices: ['fw-1', 'fw-2'] },
        ]);
        // from the application segment into the database: the pair on one side, the database's own firewall on the other
        expect(through('app-01', 'db-01', 'PostgreSQL')?.map((p) => p.name)).toEqual(['fw-db', 'fw-pair']);
    });

    it("passes a client network through the device it arrives at, and the target segment's firewall", () => {
        expect(through('Admins', 'db-01', 'PostgreSQL')?.map((p) => p.name)).toEqual(['fw-db', 'vpn-gw']);
    });

    it('names none inside one segment, nor a decommissioned firewall or a switch', () => {
        expect(rows.filter((r) => r.firewall === 'no').every((r) => r.through.length === 0)).toBe(true);
        expect(rows.some((r) => r.through.some((p) => p.id === 'fw-old' || p.id === 'sw-1'))).toBe(false);
    });
});

describe('the openings a wireless network needs (D-41)', () => {
    const s: Snapshot = {
        ...snapshot,
        segments: [
            ...snapshot.segments,
            segment('wlan', 'Internal', { name: 'Corporate WLAN', cidrs: ['10.60.0.0/20'] }),
            segment('guest', 'Untrusted', { name: 'Guest WLAN', cidrs: ['172.31.0.0/20'] }),
        ],
        wirelessNetworks: [
            wireless('Corp', 'Wpa3Enterprise', 'wlan', { segments: ['data'] }),
            // reaches what sits in its own segment: no firewall between
            wireless('Lab', 'Wpa2Personal', 'app', { systems: ['shop'] }, { trust: 'Internal' }),
            wireless('Guest', 'OpenCaptivePortal', 'guest', {}, { trust: 'Untrusted' }),
            wireless('Old', 'Wpa2Personal', 'wlan', { segments: ['data'] }, { state: 'Retired' }),
        ],
    };
    const rows = openingRows(s);

    it("opens its segment's ranges to every active interface it may reach", () => {
        const corp = rows.filter((r) => r.remote === 'Wi-Fi Corp');
        expect(corp.map((r) => [r.from, r.to, r.protocol])).toEqual([['Wi-Fi Corp', 'db-01', 'PostgreSQL']]);
        expect(corp[0]).toMatchObject({
            fromSegment: 'Corporate WLAN',
            sources: ['10.60.0.0/20'],
            firewall: 'yes',
            crossing: 'up',
            reasons: ['wireless: Corp'],
        });
    });

    it('needs no firewall to what sits in its own segment, and nothing for a retired or reach-less one', () => {
        const lab = rows.filter((r) => r.remote === 'Wi-Fi Lab');
        expect(lab.find((r) => r.to === 'app-01')?.firewall).toBe('no');
        expect(lab.find((r) => r.to === 'db-01')?.firewall).toBe('yes');
        expect(rows.some((r) => r.remote === 'Wi-Fi Guest' || r.remote === 'Wi-Fi Old')).toBe(false);
    });
});
