import { describe, expect, it } from 'vitest';
import { component, host, hostId, link, system } from './fixture';
import { hostRows } from './hosts';
import { componentRows, systemRows, type Snapshot } from './landscape';
import { linkRows } from './lists';
import { emptyView, landscapeGraph } from './map/landscape-graph';
import { networkGraph } from './map/network-graph';

// The environment label (D-34): a system's, its components' (their system's), a host's (of what runs on it) and a link's
// two ends, so "only production" works on every list.
const on = (c: ReturnType<typeof component>, h: string): ReturnType<typeof component> => ({ ...c, host: hostId(h) });
const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    interfaces: [],
    systems: [
        system('crm', 'CRM'),
        system('crm-test', 'CRM Test', 'Live', { environment: 'QaTest' }),
        system('lab', 'Lab', 'Live', { environment: 'Development' }),
    ],
    components: [
        // test before production on db-01, development before test on test-01: the host's order is not the components'
        on(component('test-db', 'crm-test', 'Database'), 'db-01'),
        on(component('crm-db', 'crm', 'Database'), 'db-01'),
        on(component('lab-etl', 'lab', 'Service'), 'test-01'),
        on(component('test-web', 'crm-test', 'Webapp'), 'test-01'),
        on(component('old', 'lab', 'Service', [], 'Decommissioned'), 'db-01'),
    ],
    frameworks: [],
    links: [link('test-web', 'test-db', 'ReadsWrites'), link('lab-etl', 'crm-db', 'Reads')],
    accounts: [],
    certificates: [],
    vendors: [],
    sites: [],
    siteConnections: [],
    clientNetworks: [],
    segments: [],
    hosts: [host('db-01', null), host('test-01', null), host('idle-01', null)],
    identityProviders: [],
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
    signIns: [],
};

describe('environments', () => {
    it("gives a system its environment and a component its system's", () => {
        expect(systemRows(snapshot).map((r) => [r.name, r.environment])).toEqual([
            ['CRM', 'Production'],
            ['CRM Test', 'QaTest'],
            ['Lab', 'Development'],
        ]);
        const components = new Map(componentRows(snapshot).map((r) => [r.id, r.environment]));
        expect(components.get('crm-db')).toBe('Production');
        expect(components.get('test-db')).toBe('QaTest');
        expect(components.get('lab-etl')).toBe('Development');
    });

    it('gives a host the environments of its active components, production first', () => {
        const hosts = new Map(hostRows(snapshot, '2026-12-12').map((r) => [r.id, r.environments]));
        // a production and a test database on one host; the decommissioned development component doesn't count
        expect(hosts.get('db-01')).toEqual(['Production', 'QaTest']);
        expect(hosts.get('test-01')).toEqual(['QaTest', 'Development']);
        expect(hosts.get('idle-01')).toEqual([]);
    });

    it("gives a link both ends' environments, so a development system reading production shows", () => {
        const links = new Map(linkRows(snapshot).map((r) => [r.id, [r.sourceEnvironment, r.targetEnvironment]]));
        expect(links.get('test-web>test-db')).toEqual(['QaTest', 'QaTest']);
        expect(links.get('lab-etl>crm-db')).toEqual(['Development', 'Production']);
    });

    it('draws only one environment on the map when asked', () => {
        const all = landscapeGraph(snapshot);
        expect(all.systems.map((x) => x.name)).toEqual(['CRM', 'CRM Test', 'Lab']);
        const production = landscapeGraph(snapshot, { ...emptyView, environment: 'Production' });
        expect(production.systems.map((x) => x.name)).toEqual(['CRM']);
        // the development system reading production is not drawn, nor its arrow
        expect(production.arrows).toEqual([]);
        expect(
            landscapeGraph(snapshot, { ...emptyView, environment: 'Development' }).systems.map((x) => x.name),
        ).toEqual(['Lab']);
    });

    it('draws only the hosts and links of one environment in the network view when asked', () => {
        const hosts = (environment?: 'Production' | 'QaTest') =>
            networkGraph(snapshot, environment)
                .systems.flatMap((x) => x.components)
                .map((h) => [h.name, h.components]);
        expect(hosts()).toEqual([
            ['db-01', ['CRM Test/test-db', 'CRM/crm-db']],
            ['idle-01', []],
            ['test-01', ['CRM Test/test-web', 'Lab/lab-etl']],
        ]);
        // a host shared with test shows only its production component; a host without one is not drawn
        expect(hosts('Production')).toEqual([['db-01', ['CRM/crm-db']]]);
        expect(networkGraph(snapshot, 'QaTest').arrows.map((a) => a.id)).toEqual(['test-01>db-01']);
    });
});
