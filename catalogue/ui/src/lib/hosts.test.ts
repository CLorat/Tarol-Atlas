import { describe, expect, it } from 'vitest';
import { component, framework, host, hostId, system } from './fixture';
import { hostRows } from './hosts';
import { componentRows, majorRows, type Snapshot } from './landscape';

const today = '2026-12-12';
const on = (c: ReturnType<typeof component>, h: string): ReturnType<typeof component> => ({ ...c, host: hostId(h) });
const snapshot: Snapshot = {
    interfaces: [],
    systems: [system('shop', 'Webshop'), system('erp', 'ERP')],
    components: [
        on(component('api', 'shop', 'Service'), 'app-01'),
        on(component('core', 'erp', 'Service'), 'app-01'),
        on(component('old', 'erp', 'Service', [], 'Decommissioned'), 'app-01'),
        on(component('db', 'shop', 'Database'), 'db-01'),
        component('pay', 'shop', 'External'),
    ],
    frameworks: [
        {
            ...framework('ubuntu', 'Ubuntu', [
                ['20.04', '2025-05-31'],
                ['24.04', '2029-05-31'],
            ]),
            category: 'OperatingSystem',
        },
    ],
    links: [],
    accounts: [],
    certificates: [],
    vendors: [],
    sites: [],
    siteConnections: [],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    segments: [],
    hosts: [
        host('app-01', ['ubuntu', '24.04']),
        host('db-01', ['ubuntu', '20.04']),
        host('nas-01', null, 'Active', { kind: 'Appliance' }),
        host('gone-01', ['ubuntu', '20.04'], 'Decommissioned'),
    ],
};

describe('hosts', () => {
    const rows = new Map(hostRows(snapshot, today).map((r) => [r.id, r]));

    it('lists the active components on a host and their systems', () => {
        const app = rows.get('app-01');
        expect(app?.components).toEqual(['ERP/core', 'Webshop/api']);
        expect(app?.systems).toEqual(['ERP', 'Webshop']);
        expect(app?.systemIds).toEqual(['erp', 'shop']);
        expect(rows.get('nas-01')?.components).toEqual([]);
    });

    it("gives the operating system's major and its support on the day", () => {
        expect(rows.get('app-01')).toMatchObject({ os: 'Ubuntu', osVersion: '24.04', support: 'supported' });
        expect(rows.get('db-01')).toMatchObject({
            os: 'Ubuntu',
            osVersion: '20.04',
            endOfSupport: '2025-05-31',
            support: 'ended',
        });
        expect(rows.get('nas-01')).toMatchObject({ os: '', osVersion: '', support: null });
    });

    it('names the host a component runs on, or none', () => {
        const components = new Map(componentRows(snapshot).map((r) => [r.id, r]));
        expect(components.get('api')).toMatchObject({ host: 'app-01', hostId: 'app-01' });
        expect(components.get('pay')).toMatchObject({ host: '', hostId: null });
    });

    it("counts an operating system's active hosts as its major's users, and their components' systems", () => {
        const majors = new Map(majorRows(snapshot, today).map((r) => [r.major, r]));
        // the decommissioned host and the decommissioned component don't count
        expect(majors.get('20.04')?.usedBy).toEqual(['db-01']);
        expect(majors.get('20.04')?.systems).toEqual(['Webshop']);
        expect(majors.get('24.04')?.usedBy).toEqual(['app-01']);
        expect(majors.get('24.04')?.systems).toEqual(['ERP', 'Webshop']);
    });
});
