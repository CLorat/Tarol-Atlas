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
        component('files', 'erp', 'Share'),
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
    it('lists stores with their users and the other systems that depend on them', () => {
        expect(
            storeRows(snapshot).map((r) => [r.name, r.kind, r.engine, r.users.map((u) => u.label), r.otherSystems]),
        ).toEqual([
            ['db', 'Database', ['PostgreSQL 16'], ['ERP/api', 'Webshop/web'], ['ERP']],
            ['files', 'Share', [], ['Webshop/web'], ['Webshop']],
        ]);
    });
});

describe('protection needs', () => {
    it("gives a store its system's confidentiality and integrity", () => {
        expect(storeRows(snapshot).map((r) => [r.name, r.confidentiality, r.integrity])).toEqual([
            ['db', 'High', 'High'],
            ['files', 'Normal', 'VeryHigh'],
        ]);
    });
});
