import { describe, expect, it } from 'vitest';
import type { ComponentDetails, FrameworkDetails, FrameworkId, LinksRow, SoftwareSystemId } from './api';
import { componentRows, majorRows, storeRows, support, systemRows, type Snapshot } from './landscape';

const sys = (id: string) => id as SoftwareSystemId;
const fw = (id: string) => id as FrameworkId;
const component = (
    id: string,
    system: string,
    kind: ComponentDetails['kind'],
    uses: [string, string][] = [],
    state: ComponentDetails['state'] = 'Active',
): ComponentDetails => ({
    id,
    system: sys(system),
    name: id,
    kind,
    description: null,
    frameworks: uses.map(([framework, major]) => ({ framework: fw(framework), major })),
    confidentiality: null,
    integrity: null,
    availability: null,
    assessmentReason: null,
    state,
});
const link = (
    source: string,
    target: string,
    kind: LinksRow['kind'],
    state: LinksRow['state'] = 'Active',
): LinksRow => ({
    id: `${source}>${target}`,
    source: source,
    target: target,
    kind,
    purpose: null,
    protocol: null,
    state,
});
const framework = (id: string, name: string, majors: [string, string | null][]): FrameworkDetails => ({
    id,
    name,
    category: 'Runtime',
    website: null,
    majors: majors.map(([version, endOfSupport]) => ({ version, endOfSupport })),
});

const snapshot: Snapshot = {
    systems: [
        {
            id: 'shop',
            name: 'Webshop',
            owner: 'Team Shop',
            confidentiality: 'High',
            integrity: 'High',
            availability: 'VeryHigh',
            state: 'Live',
        },
        {
            id: 'erp',
            name: 'ERP',
            owner: null,
            confidentiality: 'Normal',
            integrity: 'VeryHigh',
            availability: 'High',
            state: 'Live',
        },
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
    it('counts active components and lists their frameworks once', () => {
        expect(systemRows(snapshot)).toEqual([
            {
                id: 'shop',
                name: 'Webshop',
                owner: 'Team Shop',
                confidentiality: 'High',
                integrity: 'High',
                availability: 'VeryHigh',
                state: 'Live',
                components: 2,
                frameworks: ['.NET 8', 'PostgreSQL 16'],
            },
            {
                id: 'erp',
                name: 'ERP',
                owner: '',
                confidentiality: 'Normal',
                integrity: 'VeryHigh',
                availability: 'High',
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
            { need: 'High', local: false },
            { need: 'VeryHigh', local: false },
            { need: 'VeryHigh', local: false },
            ['ERP', 'Webshop'],
            null,
        ]);
    });

    it('takes a need its own assessment sets, and inherits the others', () => {
        expect(need('files')).toEqual([
            { need: 'High', local: false },
            { need: 'VeryHigh', local: false },
            { need: 'Normal', local: true },
            ['ERP', 'Webshop'],
            'nightly import only',
        ]);
    });

    it('does not inherit from a user that is decommissioned', () => {
        // "old" (ERP, decommissioned) writes to db; ERP still counts through "api", so check with api's link removed
        const without = { ...snapshot, links: snapshot.links.filter((l) => l.source !== 'api') };
        const p = storeRows(without).find((r) => r.name === 'db')!.protection;
        expect(p.servedSystems).toEqual(['Webshop']);
        expect(p.integrity).toEqual({ need: 'High', local: false });
    });
});

describe('protection needs of any component (D-10)', () => {
    const of = (s: Snapshot, name: string) => componentRows(s).find((r) => r.name === name)!.protection;

    it('inherits only its own system while nothing active uses it', () => {
        // web -> api is removed
        expect(of(snapshot, 'api')).toEqual({
            confidentiality: { need: 'Normal', local: false },
            integrity: { need: 'VeryHigh', local: false },
            availability: { need: 'High', local: false },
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
