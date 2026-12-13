import { describe, expect, it } from 'vitest';
import { clientNetwork, component, host, hostId, link, offered, segment, system } from './fixture';
import type { Snapshot } from './landscape';
import { openingRows } from './openings';

const on = (c: ReturnType<typeof component>, h: string): ReturnType<typeof component> => ({ ...c, host: hostId(h) });
const inside = (h: ReturnType<typeof host>, x: string): ReturnType<typeof host> => ({ ...h, segment: x });
// web (DMZ) calls api and batch on one application host; api and batch read the database; the api calls a SaaS on no host;
// a cache on the web host is called by the web on the same host
const snapshot: Snapshot = {
    teams: [],
    people: [],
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
    regimes: [],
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
