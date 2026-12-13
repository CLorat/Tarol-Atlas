import { describe, expect, it } from 'vitest';
import { component, emptySnapshot, inPart, link, offered, subsystem, system } from './fixture';
import { impactOf } from './impact';
import { componentRows, type Snapshot } from './landscape';
import { definitions, linkRows } from './lists';
import { core, partLabel, partsLabel, partsOf, partsTouched, rollup, subsystemRows } from './subsystems';

// The ERP is split into Finance and HR; its database is in the core. The CRM isn't split. Finance's batch writes the
// database; HR's payroll too. The CRM's api reads the ERP's database: so the ERP's very high integrity reaches it.
const snapshot = (): Snapshot => ({
    ...emptySnapshot,
    systems: [
        system('erp', 'ERP', 'Live', {
            integrity: 'VeryHigh',
            recoveryTime: 'Hours4',
            dataCategories: ['FinancialData'],
        }),
        system('crm', 'CRM', 'Live', { availability: 'High', recoveryTime: 'Hour1' }),
    ],
    subsystems: [
        subsystem('fin', 'erp', 'Finance', 'Active', { team: 'pay', teamName: 'Payments' }),
        subsystem('hr', 'erp', 'HR'),
        subsystem('old', 'erp', 'Archive', 'Retired'),
    ],
    components: [
        inPart(component('batch', 'erp', 'Service'), 'fin'),
        inPart(component('payroll', 'erp', 'Service'), 'hr'),
        inPart(component('gone', 'erp', 'Service', [], 'Decommissioned'), 'hr'),
        component('erp-db', 'erp', 'Database'),
        component('crm-api', 'crm', 'Service'),
    ],
    interfaces: [offered('erp-db', 'sql')],
    links: [
        link('batch', 'erp-db', 'ReadsWrites', 'Active', 'sql'),
        link('payroll', 'erp-db', 'ReadsWrites', 'Active', 'sql'),
        link('crm-api', 'erp-db', 'Reads', 'Active', 'sql'),
    ],
    frameworks: [],
    accounts: [],
    certificates: [],
    vendors: [],
    hosts: [],
    sites: [],
    siteConnections: [],
    segments: [],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    regimes: [],
    retentions: [],
    teams: [],
    people: [],
    networkDevices: [],
    haGroups: [],
    devices: [],
    deviceConnections: [],
    wirelessNetworks: [],
    notes: [],
    backups: [],
});

describe('subsystems (D-66 … D-68)', () => {
    it('names a part with its system, the core as "(core)"', () => {
        expect(partLabel('ERP', 'Finance')).toBe('ERP / Finance');
        expect(partLabel('ERP', '')).toBe(`ERP / ${core}`);
        expect(partsLabel('ERP', ['Finance', 'HR'])).toBe('ERP / Finance, HR');
        expect(partsLabel('CRM', [])).toBe('CRM');
    });

    it("gives every component its subsystem, empty for the system's core", () => {
        const rows = componentRows(snapshot());
        expect(rows.find((r) => r.id === 'batch')).toMatchObject({ subsystem: 'Finance', subsystemId: 'fin' });
        expect(rows.find((r) => r.id === 'erp-db')).toMatchObject({ subsystem: '', subsystemId: null });
    });

    it('rolls a subsystem up from its active components: the strictest needs, objectives and data', () => {
        const s = snapshot();
        const rows = subsystemRows(s, componentRows(s));
        const hr = rows.find((r) => r.id === 'hr');
        // payroll is active, "gone" is decommissioned and not counted
        expect(hr).toMatchObject({ system: 'ERP', components: 1, integrity: 'VeryHigh', rto: 'Hours4' });
        expect(hr?.data).toEqual(['FinancialData']);
        expect(rows.find((r) => r.id === 'fin')).toMatchObject({ owner: 'Payments', ownerId: 'pay' });
        // a subsystem without active components has nothing to roll up
        expect(rollup([])).toMatchObject({ components: 0, confidentiality: 'Normal', rto: null, data: [] });
    });

    it("groups a system's components by subsystem, the core last; a retired part only while a component names it", () => {
        const s = snapshot();
        const parts = partsOf(s, 'erp', componentRows(s));
        expect(parts.map((p) => p.name)).toEqual(['Finance', 'HR', core]);
        expect(parts[2]?.rows.map((r) => r.id)).toEqual(['erp-db']);
        // the database serves the CRM too, so the core rolls up the CRM's high availability (D-11)
        expect(parts[2]?.rollup).toMatchObject({ integrity: 'VeryHigh', availability: 'High', rto: 'Hour1' });
        // a system that isn't split is one group, its core
        expect(partsOf(s, 'crm', componentRows(s)).map((p) => p.name)).toEqual([core]);
    });

    it('names the parts a set of components touches, only for split systems', () => {
        const touched = partsTouched(snapshot(), ['erp-db', 'payroll', 'crm-api']);
        expect(touched.get('erp')).toEqual(['HR', core]);
        expect(touched.has('crm')).toBe(false);
    });

    it('says which subsystems "what is affected" hits: "ERP / Finance, HR, (core)"', () => {
        const impact = impactOf(snapshot(), [{ kind: 'component', id: 'erp-db' }]);
        const erp = impact.systems.find((x) => x.id === 'erp');
        // the database goes down (core); Finance's batch and HR's payroll need it
        expect(erp?.subsystems).toEqual(['Finance', 'HR', core]);
        expect(impact.systems.find((x) => x.id === 'crm')?.subsystems).toEqual([]);
    });

    it('filters components and links by subsystem, either end of a link', () => {
        const s = snapshot();
        const lists = definitions((k) => k, '2026-12-13');
        const filter = lists.components.filters.find((f) => f.key === 'subsystem');
        const components = componentRows(s);
        expect(components.flatMap((r) => filter?.values(r) ?? [])).toContain('ERP / Finance');
        expect(filter?.values(components.find((r) => r.id === 'crm-api') ?? components[0]!)).toEqual([`CRM / ${core}`]);
        const linkFilter = lists.links.filters.find((f) => f.key === 'subsystem');
        const reads = linkRows(s).find((l) => l.source === 'crm-api');
        expect(reads && linkFilter?.values(reads)).toEqual([`CRM / ${core}`, `ERP / ${core}`]);
    });
});
