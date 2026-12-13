import { describe, expect, it } from 'vitest';
import { component, framework, link, system } from './fixture';
import { componentRows, majorRows, storeRows, support, systemRows, type Snapshot } from './landscape';

const snapshot: Snapshot = {
    teams: [],
    people: [],
    reviewCampaigns: [],
    interfaces: [],
    accounts: [],
    certificates: [],
    vendors: [],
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
    segments: [],
    hosts: [],
    systems: [
        {
            ...system('shop', 'Webshop'),
            team: 'payments',
            teamName: 'Payments',
            confidentiality: 'High',
            integrity: 'High',
            availability: 'VeryHigh',
            components: 2,
        },
        { ...system('erp', 'ERP'), integrity: 'VeryHigh', availability: 'High', components: 2 },
    ],
    components: [
        component('web', 'shop', 'Webapp', [
            ['net', '8'],
            ['net', '8'],
        ]),
        component('db', 'shop', 'Database', [['pg', '16']]),
        component('api', 'erp', 'Service', [['net', '6']]),
        component('old', 'erp', 'Service', [['net', '6']], 'Decommissioned'),
        // its own assessment lowers availability: only a nightly import mounts it
        { ...component('files', 'erp', 'Share'), availability: 'Normal', assessmentReason: 'nightly import only' },
    ],
    frameworks: [
        framework('net', '.NET', [
            ['6', '2024-11-12'],
            ['8', '2026-11-10'],
            ['10', '2028-11-14'],
        ]),
        framework('pg', 'PostgreSQL', [['16', null]]),
    ],
    links: [
        link('web', 'db', 'ReadsWrites'),
        link('api', 'db', 'Reads'),
        link('web', 'api', 'Calls', 'Removed'),
        link('old', 'db', 'Writes'),
        link('web', 'files', 'Mounts'),
    ],
};

describe('systems', () => {
    it("takes the active components' count from the list's rollup and lists their frameworks once", () => {
        expect(systemRows(snapshot)).toEqual([
            {
                id: 'shop',
                name: 'Webshop',
                owner: 'Payments',
                ownerId: 'payments',
                confidentiality: 'High',
                environment: 'Production',
                classification: null,
                categories: [],
                regimes: [],
                dataSuggests: 'Normal',
                personalOutsideProduction: [],
                integrity: 'High',
                availability: 'VeryHigh',
                rto: null,
                rpo: null,
                state: 'Live',
                components: 2,
                frameworks: ['.NET 8', 'PostgreSQL 16'],
            },
            {
                id: 'erp',
                name: 'ERP',
                owner: '',
                ownerId: null,
                confidentiality: 'Normal',
                environment: 'Production',
                classification: null,
                categories: [],
                regimes: [],
                dataSuggests: 'Normal',
                personalOutsideProduction: [],
                integrity: 'VeryHigh',
                availability: 'High',
                rto: null,
                rpo: null,
                state: 'Live',
                components: 2,
                frameworks: ['.NET 6'],
            },
        ]);
    });
});

describe('components', () => {
    it('names neighbours as System/component and leaves out removed links and decommissioned ends', () => {
        const db = componentRows(snapshot).find((r) => r.id === 'db')!;
        expect(db.system).toBe('Webshop');
        expect(db.neededBy).toEqual([
            { component: 'api', label: 'ERP/api', kind: 'Reads' },
            { component: 'web', label: 'Webshop/web', kind: 'ReadsWrites' },
        ]);
        const web = componentRows(snapshot).find((r) => r.id === 'web')!;
        expect(web.needs.map((n) => n.label)).toEqual(['ERP/files', 'Webshop/db']);
        expect(web.frameworks).toEqual(['.NET 8']);
    });
});

describe('frameworks by major', () => {
    it('gives each major its support on the day and its users', () => {
        const rows = majorRows(snapshot, '2026-12-05');
        expect(rows.map((r) => [r.framework, r.major, r.support, r.usedBy, r.systems])).toEqual([
            ['.NET', '6', 'ended', ['ERP/api'], ['ERP']],
            ['.NET', '8', 'ended', ['Webshop/web'], ['Webshop']],
            ['.NET', '10', 'supported', [], []],
            ['PostgreSQL', '16', 'unknown', ['Webshop/db'], ['Webshop']],
        ]);
    });

    it('says ending within 180 days', () => {
        expect(support('2027-06-03', '2026-12-05')).toBe('ending');
        expect(support('2027-06-04', '2026-12-05')).toBe('supported');
        expect(support('2026-12-05', '2026-12-05')).toBe('ending');
        expect(support('2026-12-04', '2026-12-05')).toBe('ended');
    });
});

describe('databases and shares', () => {
    it('lists stores with their engine and users', () => {
        expect(storeRows(snapshot).map((r) => [r.name, r.kind, r.engine, r.users.map((u) => u.label)])).toEqual([
            ['db', 'Database', ['PostgreSQL 16'], ['ERP/api', 'Webshop/web']],
            ['files', 'Share', [], ['Webshop/web']],
        ]);
    });
});

describe('protection needs of a store', () => {
    // Webshop: C high, I high, A very high. ERP: C normal, I very high, A high.
    const need = (name: string) => {
        const p = storeRows(snapshot).find((r) => r.name === name)!.protection;
        return [p.confidentiality, p.integrity, p.availability, p.servedSystems, p.reason];
    };

    it("inherits the highest need of the systems it serves: its own and its users'", () => {
        expect(need('db')).toEqual([
            { need: 'High', local: false, inherited: 'High' },
            { need: 'VeryHigh', local: false, inherited: 'VeryHigh' },
            { need: 'VeryHigh', local: false, inherited: 'VeryHigh' },
            ['ERP', 'Webshop'],
            null,
        ]);
    });

    it('takes a need its own assessment sets, and inherits the others', () => {
        expect(need('files')).toEqual([
            { need: 'High', local: false, inherited: 'High' },
            { need: 'VeryHigh', local: false, inherited: 'VeryHigh' },
            { need: 'Normal', local: true, inherited: 'VeryHigh' },
            ['ERP', 'Webshop'],
            'nightly import only',
        ]);
    });

    it('does not inherit from a user that is decommissioned', () => {
        // "old" (ERP, decommissioned) writes to db; ERP still counts through "api", so check with api's link removed
        const without = { ...snapshot, links: snapshot.links.filter((l) => l.source !== 'api') };
        const p = storeRows(without).find((r) => r.name === 'db')!.protection;
        expect(p.servedSystems).toEqual(['Webshop']);
        expect(p.integrity).toEqual({ need: 'High', local: false, inherited: 'High' });
    });
});

describe('protection needs of any component (D-10)', () => {
    const of = (s: Snapshot, name: string) => componentRows(s).find((r) => r.name === name)!.protection;

    it('inherits only its own system while nothing active uses it', () => {
        // web -> api is removed
        expect(of(snapshot, 'api')).toEqual({
            confidentiality: { need: 'Normal', local: false, inherited: 'Normal' },
            integrity: { need: 'VeryHigh', local: false, inherited: 'VeryHigh' },
            availability: { need: 'High', local: false, inherited: 'High' },
            servedSystems: ['ERP'],
            reason: null,
        });
    });

    it('inherits the highest need of the systems of its active users, like a store', () => {
        const called = { ...snapshot, links: [...snapshot.links, link('web', 'api', 'Calls')] };
        const p = of(called, 'api');
        expect([p.confidentiality.need, p.integrity.need, p.availability.need]).toEqual([
            'High',
            'VeryHigh',
            'VeryHigh',
        ]);
        expect(p.servedSystems).toEqual(['ERP', 'Webshop']);
    });
});

describe('protection needs along chains of links (D-11)', () => {
    // A (availability very high) -> B's service -> B's database; B itself needs little
    const chain: Snapshot = {
        teams: [],
        people: [],
        reviewCampaigns: [],
        interfaces: [],
        accounts: [],
        certificates: [],
        vendors: [],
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
        segments: [],
        hosts: [],
        systems: [
            { ...system('a', 'Shop'), availability: 'VeryHigh', confidentiality: 'High' },
            system('b', 'Backend'),
        ],
        components: [component('a1', 'a', 'Webapp'), component('b1', 'b', 'Service'), component('b2', 'b', 'Database')],
        frameworks: [],
        links: [link('a1', 'b1', 'Calls'), link('b1', 'b2', 'ReadsWrites')],
    };
    const of = (s: Snapshot, id: string) => componentRows(s).find((r) => r.id === id)!.protection;

    it('passes a need down every link, not only the first', () => {
        const p = of(chain, 'b2');
        expect([p.confidentiality.need, p.integrity.need, p.availability.need]).toEqual(['High', 'Normal', 'VeryHigh']);
        expect(p.servedSystems).toEqual(['Backend', 'Shop']);
    });

    it("passes on a user's own assessment instead of what it inherits", () => {
        const lowered: Snapshot = {
            ...chain,
            components: chain.components.map((c) =>
                c.id === 'b1' ? { ...c, availability: 'Normal', assessmentReason: 'batch only' } : c,
            ),
        };
        expect(of(lowered, 'b1').availability).toEqual({ need: 'Normal', local: true, inherited: 'VeryHigh' });
        expect(of(lowered, 'b2').availability).toEqual({ need: 'Normal', local: false, inherited: 'Normal' });
        expect(of(lowered, 'b2').confidentiality.need).toBe('High');
    });

    it('ends on a cycle', () => {
        const cyclic = { ...chain, links: [...chain.links, link('b2', 'a1', 'Calls')] };
        expect(of(cyclic, 'a1').availability.need).toBe('VeryHigh');
        expect(of(cyclic, 'b2').servedSystems).toEqual(['Backend', 'Shop']);
    });
});

describe('recovery objectives along chains of links (D-30)', () => {
    // Shop (RTO 1 h, RPO 4 h) -> Backend's service -> Backend's database; Backend itself: RTO 1 day, RPO 15 min
    const chain: Snapshot = {
        teams: [],
        people: [],
        reviewCampaigns: [],
        interfaces: [],
        accounts: [],
        certificates: [],
        vendors: [],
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
        segments: [],
        hosts: [],
        systems: [
            system('a', 'Shop', 'Live', { recoveryTime: 'Hour1', recoveryPoint: 'Hours4' }),
            system('b', 'Backend', 'Live', { recoveryTime: 'Day1', recoveryPoint: 'Minutes15' }),
            system('c', 'Reporting'),
        ],
        components: [
            component('a1', 'a', 'Webapp'),
            component('b1', 'b', 'Service'),
            component('b2', 'b', 'Database'),
            component('c1', 'c', 'Service'),
        ],
        frameworks: [],
        links: [link('a1', 'b1', 'Calls'), link('b1', 'b2', 'ReadsWrites')],
    };
    const of = (s: Snapshot, id: string) => componentRows(s).find((r) => r.id === id)!.recovery;

    it('gives a shared database the strictest objective of every system that uses it, and names that system', () => {
        expect(of(chain, 'b2')).toEqual({
            rto: { objective: 'Hour1', systemId: 'a', system: 'Shop', own: false },
            rpo: { objective: 'Minutes15', systemId: 'b', system: 'Backend', own: true },
        });
    });

    it('keeps its own system on a tie, and has none where no system agreed one', () => {
        const tied: Snapshot = {
            ...chain,
            systems: chain.systems.map((x) => (x.id === 'b' ? { ...x, recoveryTime: 'Hour1' as const } : x)),
        };
        expect(of(tied, 'b2').rto).toEqual({ objective: 'Hour1', systemId: 'b', system: 'Backend', own: true });
        expect(of(chain, 'c1')).toEqual({ rto: null, rpo: null });
    });

    it('passes nothing over a removed link or from a decommissioned user', () => {
        const removed = { ...chain, links: [link('a1', 'b1', 'Calls', 'Removed'), link('b1', 'b2', 'ReadsWrites')] };
        expect(of(removed, 'b2').rto?.objective).toBe('Day1');
        const gone: Snapshot = {
            ...chain,
            components: chain.components.map((c) => (c.id === 'a1' ? { ...c, state: 'Decommissioned' as const } : c)),
        };
        expect(of(gone, 'b2').rto?.objective).toBe('Day1');
    });

    it('ends on a cycle', () => {
        const cyclic = { ...chain, links: [...chain.links, link('b2', 'a1', 'Calls')] };
        expect(of(cyclic, 'a1').rpo).toEqual({ objective: 'Minutes15', systemId: 'b', system: 'Backend', own: false });
        expect(of(cyclic, 'b2').rto?.objective).toBe('Hour1');
    });

    it('lists the objectives on the systems', () => {
        expect(systemRows(chain).map((r) => [r.name, r.rto, r.rpo])).toEqual([
            ['Shop', 'Hour1', 'Hours4'],
            ['Backend', 'Day1', 'Minutes15'],
            ['Reporting', null, null],
        ]);
    });
});
