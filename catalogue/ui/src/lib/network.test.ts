import { describe, expect, it } from 'vitest';
import {
    clientNetwork,
    component,
    host,
    hostId,
    link,
    offered,
    segment,
    site,
    siteConnection,
    system,
} from './fixture';
import { hostRows } from './hosts';
import type { Snapshot } from './landscape';
import {
    clientNetworkRows,
    exposedRows,
    linkCrossings,
    remoteAccess,
    segmentRows,
    siteConnectionRows,
    siteRows,
} from './network';

const on = (c: ReturnType<typeof component>, h: string): ReturnType<typeof component> => ({ ...c, host: hostId(h) });
const at = (h: ReturnType<typeof host>, s: string): ReturnType<typeof host> => ({ ...h, site: s });
// Frankfurt runs the WMS; Hamburg the scanner gateway, which calls the WMS; Munich only a host whose component is gone.
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    systems: [system('wms', 'Warehouse'), system('erp', 'ERP')],
    components: [
        on(component('api', 'wms', 'Service'), 'app-fra'),
        on(component('db', 'wms', 'Database'), 'db-fra'),
        on(component('gateway', 'wms', 'Service'), 'gw-ham'),
        on(component('old', 'erp', 'Service', [], 'Decommissioned'), 'old-muc'),
        on(component('erp', 'erp', 'Service'), 'old-muc'),
    ],
    frameworks: [],
    interfaces: [offered('api'), offered('db', 'sql'), offered('erp')],
    links: [
        link('gateway', 'api', 'Calls'),
        link('api', 'db', 'Reads', 'Active', 'sql'),
        link('old', 'erp', 'Calls'),
        link('erp', 'api', 'Calls'),
    ],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [
        at(host('app-fra'), 'fra'),
        at(host('db-fra'), 'fra'),
        at(host('gw-ham'), 'ham'),
        at(host('old-muc', null, 'Decommissioned'), 'muc'),
        host('nowhere'),
    ],
    sites: [
        site('fra', 'DataCentre', { name: 'Frankfurt DC', providerName: 'Colo' }),
        site('ham', 'Office', { name: 'Hamburg warehouse' }),
        site('muc', 'Office', { name: 'Munich office' }),
        site('ber', 'Office', { name: 'Berlin office', state: 'Closed' }),
    ],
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
    segments: [],
    siteConnections: [
        siteConnection('vpn-ham', 'ham', 'fra', { siteName: 'Hamburg warehouse', peerName: 'Frankfurt DC' }),
        siteConnection('mpls-ham', 'fra', 'ham', {
            siteName: 'Frankfurt DC',
            peerName: 'Hamburg warehouse',
            kind: 'Mpls',
        }),
        siteConnection('mpls-muc', 'muc', 'fra', { siteName: 'Munich office', peerName: 'Frankfurt DC' }),
        siteConnection('old-ber', 'ber', 'fra', { state: 'Ended' }),
    ],
};

describe('sites', () => {
    const rows = new Map(siteRows(snapshot).map((r) => [r.id, r]));

    it('lists the active hosts at a site and the systems running there', () => {
        expect(rows.get('fra')?.hosts).toEqual(['app-fra', 'db-fra']);
        expect(rows.get('fra')?.systems).toEqual(['Warehouse']);
        expect(rows.get('fra')?.provider).toBe('Colo');
        // a decommissioned host is not at the site any more, nor what ran on it
        expect(rows.get('muc')?.hosts).toEqual([]);
        expect(rows.get('muc')?.systems).toEqual([]);
    });

    it('lists the sites it is joined to by an active connection, whichever end it is', () => {
        expect(rows.get('fra')?.connectedTo).toEqual(['Hamburg warehouse', 'Munich office']);
        expect(rows.get('ham')?.connectedTo).toEqual(['Frankfurt DC']);
        // an ended connection joins nothing
        expect(rows.get('ber')?.connectedTo).toEqual([]);
    });
});

describe('site connections', () => {
    const rows = new Map(siteConnectionRows(snapshot).map((r) => [r.id, r]));

    it('carries the active links between components at its two sites, in either direction', () => {
        expect(rows.get('vpn-ham')?.carries).toEqual(['Warehouse/gateway → Warehouse/api']);
        expect(rows.get('vpn-ham')?.systems).toEqual(['Warehouse']);
        // the same pair, written the other way round, carries the same links
        expect(rows.get('mpls-ham')?.carries).toEqual(['Warehouse/gateway → Warehouse/api']);
        // a link inside one site crosses no connection; a component on a decommissioned host is at no site
        expect(rows.get('mpls-muc')?.carries).toEqual([]);
        expect(rows.get('old-ber')?.carries).toEqual([]);
    });

    it('names the other active paths between the same sites', () => {
        expect(rows.get('vpn-ham')?.otherPaths).toEqual(['mpls-ham']);
        expect(rows.get('mpls-ham')?.otherPaths).toEqual(['vpn-ham']);
        expect(rows.get('mpls-muc')?.otherPaths).toEqual([]);
    });

    it('names its sites from the list and its kind', () => {
        expect(rows.get('mpls-ham')).toMatchObject({ site: 'Frankfurt DC', peer: 'Hamburg warehouse', kind: 'Mpls' });
        // without the copies, the names come from the sites
        expect(rows.get('old-ber')).toMatchObject({ site: 'Berlin office', peer: 'Frankfurt DC', state: 'Ended' });
    });
});

describe("a host's site", () => {
    it('is the site it is at, named', () => {
        const rows = new Map(hostRows(snapshot, '2026-12-12').map((r) => [r.id, r]));
        expect(rows.get('gw-ham')).toMatchObject({ site: 'Hamburg warehouse', siteId: 'ham' });
        expect(rows.get('nowhere')).toMatchObject({ site: '', siteId: null });
    });
});

describe('segments', () => {
    const inside = (h: ReturnType<typeof host>, x: string): ReturnType<typeof host> => ({ ...h, segment: x });
    const s: Snapshot = {
        ...snapshot,
        hosts: [
            inside(at(host('app-fra'), 'fra'), 'app'),
            inside(at(host('db-fra'), 'fra'), 'data'),
            inside(at(host('gw-ham'), 'ham'), 'app'),
            inside(at(host('old-muc', null, 'Decommissioned'), 'muc'), 'dmz'),
        ],
        segments: [segment('app', 'Internal'), segment('data', 'Restricted'), segment('dmz', 'Dmz')],
        // and the database calls back down into the application segment
        links: [...snapshot.links, link('db', 'gateway', 'Calls')],
    };

    it('crosses into higher trust from a lower level, and inside one segment not at all', () => {
        const c = linkCrossings(s);
        expect(c.get('api>db')).toMatchObject({ from: 'app', to: 'data', crossing: 'up' });
        expect(c.get('gateway>api')).toMatchObject({ crossing: 'inside' });
        // an end on a decommissioned host sits in no known segment
        expect(c.has('old>erp')).toBe(false);
    });

    it('lists its hosts, where its links come from, and how many from lower trust', () => {
        const rows = new Map(segmentRows(s).map((r) => [r.id, r]));
        expect(rows.get('app')?.hosts).toEqual(['app-fra', 'gw-ham']);
        expect(rows.get('data')).toMatchObject({ reachedFrom: ['app'], fromLowerTrust: 1, reaches: ['app'] });
        // from higher trust: reached, but not counted as from lower trust
        expect(rows.get('app')).toMatchObject({ reachedFrom: ['data'], fromLowerTrust: 0, reaches: ['data'] });
        expect(rows.get('dmz')?.hosts).toEqual([]);
    });
});

describe('client networks', () => {
    const inside = (h: ReturnType<typeof host>, x: string): ReturnType<typeof host> => ({ ...h, segment: x });
    // the WMS's database needs very high confidentiality; admins reach the data segment, the partner the ERP system
    const s: Snapshot = {
        ...snapshot,
        systems: [{ ...system('wms', 'Warehouse'), confidentiality: 'VeryHigh' }, system('erp', 'ERP')],
        hosts: [inside(host('app-fra'), 'app'), inside(host('db-fra'), 'data'), inside(host('old-muc'), 'app')],
        segments: [segment('app', 'Internal'), segment('data', 'Restricted')],
        clientNetworks: [
            clientNetwork('admins', 'Internal', true, { segments: ['data'] }),
            clientNetwork('partner', 'Untrusted', false, { systems: ['erp'] }),
            clientNetwork('gone', 'Untrusted', false, { segments: ['data'] }, { state: 'Retired' }),
        ],
    };

    it('may reach the active components in its segments and of its systems, with the highest need there', () => {
        const rows = new Map(clientNetworkRows(s).map((r) => [r.id, r]));
        expect(rows.get('admins')).toMatchObject({
            systems: ['Warehouse'],
            highest: 'VeryHigh',
            veryHigh: ['Warehouse/db'],
        });
        // the decommissioned component of the ERP is not reached
        expect(rows.get('partner')).toMatchObject({ systems: ['ERP'], highest: 'Normal', veryHigh: [] });
        expect(rows.get('gone')).toMatchObject({ systems: [], highest: null });
    });

    it('names the client networks that may reach a component: who reaches the very-high database from home', () => {
        const remote = remoteAccess(s);
        expect(remote.get('db')).toEqual(['admins']);
        expect(remote.get('erp')).toEqual(['partner']);
        expect(remote.get('api')).toBeUndefined();
    });
});

describe('exposed interfaces', () => {
    const inside = (h: ReturnType<typeof host>, x: string): ReturnType<typeof host> => ({ ...h, segment: x });
    const s: Snapshot = {
        ...snapshot,
        systems: [{ ...system('wms', 'Warehouse'), confidentiality: 'High' }, system('erp', 'ERP')],
        hosts: [at(inside(host('app-fra'), 'app'), 'fra'), host('db-fra'), at(host('gw-ham'), 'ham')],
        segments: [segment('app', 'Internal', { name: 'FRA Application' })],
        interfaces: [
            { ...offered('api'), exposure: 'Internet' },
            { ...offered('db', 'sql'), exposure: 'Partners' },
            { ...offered('erp'), exposure: 'Internet' },
            { ...offered('gateway'), exposure: 'Internal' },
            { ...offered('gateway', 'old'), exposure: 'Internet', state: 'Removed' },
            offered('api', 'admin'),
        ],
    };

    it('lists the active interfaces reachable from the internet or partners, of active components, and where they sit', () => {
        const rows = exposedRows(s);
        expect(rows.map((r) => [r.label, r.exposure])).toEqual([
            ['Warehouse/api:api', 'Internet'],
            ['Warehouse/db:sql', 'Partners'],
            ['ERP/erp:api', 'Internet'],
        ]);
        expect(rows[0]).toMatchObject({
            offers: 'HTTPS 443/TCP',
            host: 'app-fra',
            segment: 'FRA Application',
            trust: 'Internal',
            site: 'Frankfurt DC',
            confidentiality: 'High',
            // the gateway's and the ERP's calls
            linksIn: 2,
        });
        expect(rows[1]).toMatchObject({ segment: '', trust: null, linksIn: 1 });
        // an active component on a decommissioned host: exposed, at no known place
        expect(rows[2]).toMatchObject({ host: '', segment: '', site: '' });
    });
});
