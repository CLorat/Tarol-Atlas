import { describe, expect, it } from 'vitest';
import {
    account,
    clientNetwork,
    component,
    device,
    deviceConnection,
    framework,
    host,
    hostId,
    identityProvider,
    link,
    maintenanceWindow,
    segment,
    signIn,
    site,
    siteConnection,
    system,
} from './fixture';
import { impactOf, impactQuery, registerImpactStart, startsOf, underFourHours, type Start } from './impact';
import type { Snapshot } from './landscape';

// Frankfurt: web-01 (DMZ, Tuesday night), app-01 (application, Ubuntu 24.04), db-01 (database); Hamburg: wms-01.
// The shop's web calls the CRM's api, which reads the CRM's database; the warehouse's gateway in Hamburg calls the api
// over the VPN with an account of the directory; reporting's ETL reads the database on its own host.
const on = (c: ReturnType<typeof component>, h: string) => ({ ...c, host: hostId(h) });
const snapshot: Snapshot = {
    teams: [],
    reviewCampaigns: [],
    people: [],
    // a firewall between the application and the database segments, and one in an HA pair between the DMZ and the application
    networkDevices: [
        device('fw-db', 'Firewall', { separates: ['app', 'db'], patchWindow: 'tue' }),
        device('fw-1', 'Firewall', { separates: ['dmz', 'app'], haGroup: 'fw' }),
        device('fw-2', 'Firewall', { separates: ['dmz', 'app'], haGroup: 'fw' }),
        device('sw', 'CoreSwitch'),
    ],
    deviceConnections: [],
    wirelessNetworks: [],
    haGroups: [],
    devices: [],
    subsystems: [],
    interfaces: [],
    certificates: [],
    vendors: [],
    regimes: [],
    retentions: [],
    sites: [site('fra'), site('ham')],
    siteConnections: [siteConnection('vpn', 'fra', 'ham')],
    segments: [segment('dmz', 'Dmz'), segment('app', 'Internal'), segment('db', 'Restricted')],
    clientNetworks: [clientNetwork('admins', 'Internal', true, { segments: ['db'] })],
    identityProviders: [identityProvider('ad')],
    signIns: [signIn('crm-ad', 'crm', 'ad')],
    accounts: [account('svc-gw', 'wms', 'Service', { identityProvider: 'ad' })],
    maintenanceWindows: [maintenanceWindow('tue')],
    notes: [],
    backups: [],
    frameworks: [
        { ...framework('ubuntu', 'Ubuntu', [['24.04', null]]), category: 'OperatingSystem' },
        framework('net', '.NET', [['8', null]]),
    ],
    systems: [
        system('shop', 'Webshop', 'Live', { recoveryTime: 'Hour1', availability: 'VeryHigh', teamName: 'E-Commerce' }),
        system('crm', 'CRM', 'Live', { recoveryTime: 'Hours4', availability: 'High' }),
        system('wms', 'Warehouse', 'Live', { recoveryTime: 'Hours4', availability: 'VeryHigh' }),
        system('bi', 'Reporting', 'Live', { recoveryTime: 'Week1' }),
    ],
    hosts: [
        host('web-01', null, 'Active', { site: 'fra', segment: 'dmz', patchWindow: 'tue' }),
        host('app-01', ['ubuntu', '24.04'], 'Active', { site: 'fra', segment: 'app' }),
        host('db-01', null, 'Active', { site: 'fra', segment: 'db' }),
        host('wms-01', null, 'Active', { site: 'ham' }),
    ],
    components: [
        on(component('web', 'shop', 'Webapp'), 'web-01'),
        on(component('api', 'crm', 'Service', [['net', '8']]), 'app-01'),
        on(component('db', 'crm', 'Database'), 'db-01'),
        on(component('gw', 'wms', 'Service'), 'wms-01'),
        on(component('etl', 'bi', 'Service'), 'db-01'),
        on(component('old', 'bi', 'Service', [], 'Decommissioned'), 'app-01'),
    ],
    links: [
        link('web', 'api', 'Calls'),
        link('api', 'db', 'ReadsWrites'),
        { ...link('gw', 'api', 'Calls'), account: 'svc-gw' },
        link('etl', 'db', 'Reads'),
    ],
};
const of = (...starts: Start[]) => impactOf(snapshot, starts);
const how = (...starts: Start[]) => of(...starts).systems.map((x) => [x.name, x.how, x.through]);

describe('what is affected (D-46)', () => {
    it('takes down what runs on a host and everything that needs it, the strictest RTO first', () => {
        const i = of({ kind: 'host', id: 'app-01' });
        expect(i.starts).toEqual([{ kind: 'host', id: 'app-01', name: 'app-01' }]);
        // 1 h first; of the two 4 h systems the one with the higher availability need
        expect(how({ kind: 'host', id: 'app-01' })).toEqual([
            ['Webshop', 'needs', ['CRM/api']],
            ['Warehouse', 'needs', ['CRM/api']],
            ['CRM', 'down', ['CRM/api']],
        ]);
        expect(i.systems[0]).toMatchObject({ owner: 'E-Commerce', rto: 'Hour1', availability: 'VeryHigh' });
        // the chain: what goes down and what needs it, not what it needs; the decommissioned component isn't in it
        expect([...i.components].sort()).toEqual(['api', 'gw', 'web']);
    });

    it('follows every chain of links, not only the first', () => {
        expect(how({ kind: 'host', id: 'db-01' })).toEqual([
            ['Webshop', 'needs', ['CRM/db']],
            ['Warehouse', 'needs', ['CRM/db']],
            ['CRM', 'down', ['CRM/db']],
            ['Reporting', 'down', ['Reporting/etl']],
        ]);
    });

    it('cuts the links a line carries between its sites, unless another line joins them', () => {
        expect(how({ kind: 'siteConnection', id: 'vpn' })).toEqual([['Warehouse', 'cut', ['Warehouse/gw → CRM/api']]]);
        const redundant = {
            ...snapshot,
            siteConnections: [...snapshot.siteConnections, siteConnection('mpls', 'ham', 'fra')],
        };
        expect(impactOf(redundant, [{ kind: 'siteConnection', id: 'vpn' }]).systems).toEqual([]);
    });

    it('takes down what is at a site, in a segment or patched in a window', () => {
        expect(how({ kind: 'site', id: 'ham' })).toEqual([['Warehouse', 'down', ['Warehouse/gw']]]);
        expect(how({ kind: 'segment', id: 'dmz' })).toEqual([['Webshop', 'down', ['Webshop/web']]]);
        // the window patches web-01, and the database firewall: the api loses its database
        expect(how({ kind: 'patchWindow', id: 'tue' })).toEqual([
            ['Webshop', 'down', ['Webshop/web']],
            ['Warehouse', 'needs', ['CRM/api → CRM/db']],
            ['CRM', 'cut', ['CRM/api → CRM/db']],
        ]);
    });

    it('a firewall cuts the links between the segments it separates, unless its HA partner stays up (D-38, D-39)', () => {
        expect(how({ kind: 'networkDevice', id: 'fw-db' })).toEqual([
            ['Webshop', 'needs', ['CRM/api → CRM/db']],
            ['Warehouse', 'needs', ['CRM/api → CRM/db']],
            ['CRM', 'cut', ['CRM/api → CRM/db']],
        ]);
        expect(how({ kind: 'networkDevice', id: 'fw-1' })).toEqual([]);
        expect(how({ kind: 'networkDevice', id: 'fw-1' }, { kind: 'networkDevice', id: 'fw-2' })).toEqual([
            ['Webshop', 'cut', ['Webshop/web → CRM/api']],
        ]);
        expect(of({ kind: 'networkDevice', id: 'sw' }).systems).toEqual([]);
    });

    it('a switch takes down what runs on the hosts that lose connectivity with it (D-40)', () => {
        // wms-01 hangs on an access switch with a single uplink to sw; db-01 on sw itself
        const wired: Snapshot = {
            ...snapshot,
            networkDevices: [...snapshot.networkDevices, device('acc', 'AccessSwitch')],
            deviceConnections: [deviceConnection('acc', 'sw')],
            hosts: snapshot.hosts.map((h) =>
                h.id === 'wms-01' ? { ...h, connectedTo: 'acc' } : h.id === 'db-01' ? { ...h, connectedTo: 'sw' } : h,
            ),
        };
        const down = (id: string) =>
            impactOf(wired, [{ kind: 'networkDevice', id }])
                .systems.filter((x) => x.how === 'down')
                .map((x) => [x.name, x.through]);
        expect(down('sw')).toEqual([
            ['Warehouse', ['Warehouse/gw']],
            ['CRM', ['CRM/db']],
            ['Reporting', ['Reporting/etl']],
        ]);
        expect(down('acc')).toEqual([['Warehouse', ['Warehouse/gw']]]);
    });

    it('a patch window walks its switches, and the devices of every start go down together (D-46, D-40)', () => {
        // acc has uplinks to two core switches: one of them down leaves it connected, both cut wms-01 off
        const wired = (windowOf: (id: string) => string | null): Snapshot => ({
            ...snapshot,
            networkDevices: [
                ...snapshot.networkDevices.filter((d) => d.id !== 'sw'),
                device('sw-1', 'CoreSwitch', { patchWindow: windowOf('sw-1') }),
                device('sw-2', 'CoreSwitch', { patchWindow: windowOf('sw-2') }),
                device('acc', 'AccessSwitch', { patchWindow: windowOf('acc') }),
            ],
            deviceConnections: [deviceConnection('acc', 'sw-1'), deviceConnection('acc', 'sw-2')],
            hosts: snapshot.hosts.map((h) => (h.id === 'wms-01' ? { ...h, connectedTo: 'acc' } : h)),
        });
        const down = (s: Snapshot, ...starts: Start[]) =>
            impactOf(s, starts)
                .systems.filter((x) => x.how === 'down')
                .map((x) => x.name);
        // the window patches the access switch: what hangs on it goes down with it
        const accInWindow = wired((id) => (id === 'acc' ? 'tue' : null));
        expect(down(accInWindow, { kind: 'patchWindow', id: 'tue' })).toContain('Warehouse');
        // one core switch alone is redundant; both, as two starts or in one window, cut the access switch off
        const none = wired(() => null);
        expect(down(none, { kind: 'networkDevice', id: 'sw-1' })).not.toContain('Warehouse');
        expect(down(none, { kind: 'networkDevice', id: 'sw-1' }, { kind: 'networkDevice', id: 'sw-2' })).toContain(
            'Warehouse',
        );
        const coresInWindow = wired((id) => (id.startsWith('sw-') ? 'tue' : null));
        expect(down(coresInWindow, { kind: 'patchWindow', id: 'tue' })).toContain('Warehouse');
    });

    it('an identity provider: no sign-in where it is the way in, and links with its accounts fail', () => {
        expect(how({ kind: 'identityProvider', id: 'ad' })).toEqual([
            ['Warehouse', 'cut', ['Warehouse/gw → CRM/api']],
            ['CRM', 'signIn', ['ad']],
        ]);
    });

    it("a client network's clients lose what it reaches", () => {
        expect(how({ kind: 'clientNetwork', id: 'admins' })).toEqual([
            ['CRM', 'remote', ['admins']],
            ['Reporting', 'remote', ['admins']],
        ]);
    });

    it('a framework major: its users, and for an operating system the hosts that run it', () => {
        expect(of({ kind: 'major', id: 'net/8' }).starts[0]?.name).toBe('.NET 8');
        expect(how({ kind: 'major', id: 'ubuntu/24.04' })).toEqual(how({ kind: 'host', id: 'app-01' }));
    });

    it('a system or a component; several starts together, the worst way for each system', () => {
        expect(how({ kind: 'component', id: 'db' }).map((r) => r[0])).toEqual([
            'Webshop',
            'Warehouse',
            'CRM',
            'Reporting',
        ]);
        expect(how({ kind: 'system', id: 'bi' })).toEqual([['Reporting', 'down', ['Reporting/etl']]]);
        expect(how({ kind: 'host', id: 'web-01' }, { kind: 'host', id: 'app-01' })).toEqual([
            ['Webshop', 'down', ['Webshop/web']],
            ['Warehouse', 'needs', ['CRM/api']],
            ['CRM', 'down', ['CRM/api']],
        ]);
    });

    it('leaves out starts it does not know, and takes kinds registered later', () => {
        expect(of({ kind: 'host', id: 'nope' }, { kind: 'printer', id: 'p1' }).starts).toEqual([]);
        // a network device, as the network work will add it: the hosts behind it go down
        registerImpactStart('firewall', (s, id) =>
            id === 'fw-1'
                ? { name: 'fw-1', down: s.components.filter((c) => c.host === 'web-01').map((c) => c.id) }
                : undefined,
        );
        expect(how({ kind: 'firewall', id: 'fw-1' })).toEqual([['Webshop', 'down', ['Webshop/web']]]);
    });

    it('writes the starts in the query and reads them back; an RTO under 4 h', () => {
        const starts = [
            { kind: 'host', id: 'app-01' },
            { kind: 'major', id: 'net/8' },
        ];
        expect(impactQuery(starts)).toBe('?impact=host%3Aapp-01&impact=major%3Anet%2F8');
        expect(startsOf(impactQuery(starts))).toEqual(starts);
        expect(startsOf('?impact=nokind&list=hosts')).toEqual([]);
        expect([underFourHours('Hour1'), underFourHours('Hours4'), underFourHours(null)]).toEqual([true, false, false]);
    });
});
