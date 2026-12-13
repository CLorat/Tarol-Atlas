import { describe, expect, it } from 'vitest';
import { component, emptySnapshot, framework, host, hostId, link, system, team, vendor } from './fixture';
import { lifecycle } from './lifecycle';
import type { Snapshot } from './landscape';
import { quarterOf, quartersBetween, roadmapRows } from './roadmap';

const today = '2026-12-13';
const snapshot: Snapshot = {
    ...emptySnapshot,
    teams: [
        { ...team('sales'), name: 'Sales IT' },
        { ...team('finance'), name: 'Finance IT' },
        { ...team('shop'), name: 'E-Commerce' },
    ],
    systems: [
        system('crm', 'CRM', 'Live', {
            team: 'sales',
            sunsetOn: '2027-09-01',
            retireOn: '2028-03-31',
            availability: 'High',
        }),
        system('new', 'New CRM', 'Planned', { team: 'sales', goLiveOn: '2026-11-02' }),
        system('arch', 'Archive', 'Retiring', {
            team: 'finance',
            retireOn: '2026-11-30',
            environment: 'Production',
        }),
        system('old', 'Intranet', 'Retired', { retireOn: '2025-06-30' }),
        system('shop', 'Webshop', 'Live', { team: 'shop', confidentiality: 'VeryHigh' }),
        system('dev', 'Reporting Dev', 'Live', { environment: 'Development', retireOn: '2027-02-26' }),
    ],
    components: [
        { ...component('crm-web', 'crm', 'Webapp', [['net', '6']]), decommissionOn: '2027-08-31' },
        { ...component('arch-web', 'arch', 'Webapp'), decommissionOn: '2026-10-30' },
        { ...component('gone', 'old', 'Webapp', [['net', '6']], 'Decommissioned'), decommissionOn: '2025-05-01' },
        { ...component('shop-api', 'shop', 'Service', [['net', '8']]), host: hostId('app-01') },
        component('crm-api', 'crm', 'Service'),
    ],
    frameworks: [
        framework('net', '.NET', [
            ['6', '2024-11-12'],
            ['8', '2026-11-10'],
            ['10', '2028-11-14'],
        ]),
    ],
    hosts: [{ ...host('app-01'), decommissionOn: '2027-03-31' }],
    vendors: [
        vendor('kw', ['Maker'], { contractEnds: '2027-06-30', makesSystems: ['CRM'] }),
        vendor('gone-vendor', ['Maker'], { contractEnds: '2026-01-31', state: 'Former' }),
    ],
    links: [link('shop-api', 'crm-api', 'Calls')],
};

describe('roadmap', () => {
    const rows = roadmapRows(snapshot, today);
    const byId = new Map(rows.map((r) => [r.id, r]));

    it('gives a quarter of a day and the quarters between two', () => {
        expect(quarterOf('2027-01-01')).toBe('2027 Q1');
        expect(quarterOf('2026-12-31')).toBe('2026 Q4');
        expect(quartersBetween('2026 Q3', '2027 Q2')).toEqual(['2026 Q3', '2026 Q4', '2027 Q1', '2027 Q2']);
    });

    it("lists a system's planned dates, overdue once passed without the step and done once taken", () => {
        expect(byId.get('crm/sunset')).toMatchObject({
            kind: 'sunset',
            status: 'planned',
            quarter: '2027 Q3',
            teams: ['Sales IT'],
        });
        expect(byId.get('new/goLive')).toMatchObject({ status: 'overdue' });
        expect(byId.get('arch/retire')).toMatchObject({ status: 'overdue', quarter: '2026 Q4' });
        expect(byId.get('old/retire')).toMatchObject({ status: 'done' });
        expect(byId.get('dev/retire')).toMatchObject({ status: 'planned', environments: ['Development'] });
    });

    it('lists decommission dates of components and hosts, with the systems a host carries', () => {
        expect(byId.get('arch-web/ends')).toMatchObject({
            kind: 'componentEnds',
            subject: 'Archive/arch-web',
            status: 'overdue',
        });
        expect(byId.get('gone/ends')).toMatchObject({ status: 'done' });
        expect(byId.get('app-01/ends')).toMatchObject({ kind: 'hostEnds', systems: ['Webshop'], need: 'VeryHigh' });
    });

    it('lists the end of support of majors in use only, and contracts of active vendors', () => {
        // .NET 6 is used by crm-web (active) and gone (decommissioned): overdue; .NET 10 is used by nothing
        expect(byId.get('net/6/support')).toMatchObject({
            kind: 'endOfSupport',
            subject: '.NET 6',
            status: 'overdue',
            systems: ['CRM'],
        });
        expect(byId.get('net/8/support')).toMatchObject({ systems: ['Webshop'] });
        expect(byId.has('net/10/support')).toBe(false);
        expect(byId.get('kw/contract')).toMatchObject({ kind: 'contractEnds', status: 'planned', systems: ['CRM'] });
        expect(byId.has('gone-vendor/contract')).toBe(false);
    });

    it('sorts the earliest first', () => {
        const dates = rows.map((r) => r.date);
        expect(dates).toEqual([...dates].sort());
    });
});

describe('lifecycle', () => {
    it('offers the step that usually follows, with the systems that still depend on it', () => {
        expect(lifecycle(snapshot, 'new', today)).toEqual({ next: 'goLiveOverdue', dependants: [] });
        expect(lifecycle(snapshot, 'arch', today).next).toBe('retirementOverdue');
        expect(lifecycle(snapshot, 'crm', today)).toEqual({ next: null, dependants: ['Webshop'] });
        const inSunset = {
            ...snapshot,
            systems: snapshot.systems.map((x) =>
                x.id === 'crm' ? { ...x, state: 'Retiring' as const, retireOn: null } : x,
            ),
        };
        expect(lifecycle(inSunset, 'crm', today)).toEqual({ next: 'planRetirement', dependants: ['Webshop'] });
        const unplanned = {
            ...snapshot,
            systems: snapshot.systems.map((x) => (x.id === 'new' ? { ...x, goLiveOn: null } : x)),
        };
        expect(lifecycle(unplanned, 'new', today).next).toBe('planGoLive');
        const lateSunset = {
            ...snapshot,
            systems: snapshot.systems.map((x) => (x.id === 'crm' ? { ...x, sunsetOn: '2026-12-01' } : x)),
        };
        expect(lifecycle(lateSunset, 'crm', today).next).toBe('sunsetOverdue');
    });
});
