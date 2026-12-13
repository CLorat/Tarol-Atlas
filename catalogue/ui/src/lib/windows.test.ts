import { describe, expect, it } from 'vitest';
import { component, host, hostId, link, maintenanceWindow, system } from './fixture';
import type { Snapshot } from './landscape';
import { impactRows, nextOccurrence, occurrences, systemWindows, upcomingRows, wallClock, windowRows } from './windows';

// Saturday 2026-12-12, 09:00 in Berlin (08:00 UTC): the Saturday after the second Tuesday of December
const now = new Date('2026-12-12T08:00:00Z');
const weekly = maintenanceWindow('tue', { name: 'Tuesday night' });
const patchTuesday = maintenanceWindow('pt', {
    name: 'After Patch Tuesday',
    frequency: 'Monthly',
    week: 'Second',
    offsetDays: 4,
    start: '06:00',
});
const quarterly = maintenanceWindow('q', {
    name: 'Quarterly Saturday',
    frequency: 'Quarterly',
    weekday: 'Saturday',
    week: 'First',
    start: '06:00',
    hours: 8,
});

describe('a window on its wall clock (D-32)', () => {
    it("reads the time zone's wall clock, and none for an unknown zone", () => {
        expect(wallClock(now, 'Europe/Berlin')?.toISOString()).toBe('2026-12-12T09:00:00.000Z');
        expect(wallClock(now, 'America/New_York')?.toISOString()).toBe('2026-12-12T03:00:00.000Z');
        expect(wallClock(now, 'Mars/Olympus')).toBeNull();
        expect(nextOccurrence({ ...weekly, timeZone: 'Mars/Olympus' }, now)).toBeNull();
    });

    it('comes every week on its weekday, and runs over midnight', () => {
        expect(nextOccurrence(weekly, now)).toEqual({
            start: '2026-12-15 22:00',
            end: '2026-12-16 02:00',
            running: false,
        });
    });

    it('counts a monthly window from the n-th weekday, plus the days after: the Saturday after Patch Tuesday', () => {
        // running now (06:00–10:00 on the 12th), then in January: second Tuesday the 12th, Saturday the 16th
        expect(nextOccurrence(patchTuesday, now)).toEqual({
            start: '2026-12-12 06:00',
            end: '2026-12-12 10:00',
            running: true,
        });
        const from = wallClock(now, 'Europe/Berlin');
        expect(occurrences(patchTuesday, from!, 60).map((o) => o.start)).toEqual([
            '2026-12-12 06:00',
            '2027-01-16 06:00',
        ]);
    });

    it('comes quarterly in January, April, July and October, and on the last weekday of a month', () => {
        expect(nextOccurrence(quarterly, now)?.start).toBe('2027-01-02 06:00');
        const from = wallClock(now, 'Europe/Berlin');
        expect(occurrences(quarterly, from!, 210).map((o) => o.start)).toEqual([
            '2027-01-02 06:00',
            '2027-04-03 06:00',
            '2027-07-03 06:00',
        ]);
        const lastFriday = { ...patchTuesday, weekday: 'Friday' as const, week: 'Last' as const, offsetDays: null };
        expect(nextOccurrence(lastFriday, now)?.start).toBe('2026-12-25 06:00');
    });
});

describe('what goes down in a window (D-32)', () => {
    // shop-web (Webshop) on web-01 calls crm-api (CRM) on app-01, which reads crm-db on db-01; reporting on db-01 too
    const on = (c: ReturnType<typeof component>, h: string) => ({ ...c, host: hostId(h) });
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
        segments: [],
        frameworks: [],
        identityProviders: [],
        signIns: [],
        maintenanceWindows: [weekly, patchTuesday, quarterly, maintenanceWindow('old', { state: 'Retired' })],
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
        systems: [
            system('shop', 'Webshop', 'Live', { recoveryTime: 'Hour1' }),
            system('crm', 'CRM', 'Live', { recoveryTime: 'Hours4' }),
            system('bi', 'Reporting', 'Live', { recoveryTime: 'Week1' }),
        ],
        components: [
            on(component('web', 'shop', 'Webapp'), 'web-01'),
            on(component('api', 'crm', 'Service'), 'app-01'),
            on(component('db', 'crm', 'Database'), 'db-01'),
            on(component('dwh', 'bi', 'Database'), 'db-01'),
            on(component('old', 'bi', 'Service', [], 'Decommissioned'), 'app-01'),
        ],
        links: [link('web', 'api', 'Calls'), link('api', 'db', 'ReadsWrites')],
        hosts: [
            host('web-01', null, 'Active', { patchWindow: 'tue' }),
            host('app-01', null, 'Active', { patchWindow: 'pt' }),
            host('db-01', null, 'Active', { patchWindow: 'pt' }),
            host('gone-01', null, 'Decommissioned', { patchWindow: 'q' }),
        ],
    };
    const rows = new Map(windowRows(snapshot, now).map((r) => [r.id, r]));

    it('takes down the systems on its active hosts, and names those that need them along the links', () => {
        const pt = rows.get('pt')!;
        expect(pt.impact.hosts).toEqual(['app-01', 'db-01']);
        expect(pt.impact.components).toEqual(['CRM/api', 'CRM/db', 'Reporting/dwh']);
        expect(pt.downSystems).toEqual(['CRM', 'Reporting']);
        // the Webshop calls crm-api, which needs crm-db: it needs both, through the chain
        expect(pt.needingSystems).toEqual(['Webshop']);
        expect(pt.impact.needing.get('shop')).toEqual(['CRM/api', 'CRM/db']);
        expect(pt.strictestRto).toBe('Hours4');
        // nothing needs the Webshop's front end; a decommissioned host takes nothing down
        expect(rows.get('tue')!.needingSystems).toEqual([]);
        expect(rows.get('q')!.impact.hosts).toEqual([]);
        expect(rows.get('old')!.next).toBeNull();
    });

    it('lists a window and system per row: down, or needing what goes down', () => {
        const pt = impactRows(snapshot, now).filter((r) => r.window === 'After Patch Tuesday');
        expect(pt.map((r) => [r.system, r.how, r.through, r.rto])).toEqual([
            ['CRM', 'down', ['CRM/api', 'CRM/db'], 'Hours4'],
            ['Reporting', 'down', ['Reporting/dwh'], 'Week1'],
            ['Webshop', 'needs', ['CRM/api', 'CRM/db'], 'Hour1'],
        ]);
        // a retired window has none
        expect(impactRows(snapshot, now).some((r) => r.windowId === 'old')).toBe(false);
    });

    it('lists the comings of the next four weeks, earliest first', () => {
        const upcoming = upcomingRows(snapshot, now);
        expect(upcoming.map((r) => [r.occurrence.start, r.window, r.weekday])).toEqual([
            ['2026-12-12 06:00', 'After Patch Tuesday', 'Saturday'],
            ['2026-12-15 22:00', 'Tuesday night', 'Tuesday'],
            ['2026-12-22 22:00', 'Tuesday night', 'Tuesday'],
            ['2026-12-29 22:00', 'Tuesday night', 'Tuesday'],
            ['2027-01-02 06:00', 'Quarterly Saturday', 'Saturday'],
            ['2027-01-05 22:00', 'Tuesday night', 'Tuesday'],
        ]);
        expect(upcoming[0]?.occurrence.running).toBe(true);
    });

    it("names a system's one window when all its hosts share it, and none when they don't or one has none", () => {
        const w = systemWindows(snapshot);
        expect(w.get('crm')).toEqual({
            hosts: 2,
            windows: ['After Patch Tuesday'],
            single: 'After Patch Tuesday',
            unassigned: 0,
        });
        expect(w.get('shop')?.single).toBe('Tuesday night');
        const mixed: Snapshot = {
            ...snapshot,
            hosts: snapshot.hosts.map((h) => (h.id === 'db-01' ? { ...h, patchWindow: 'q' } : h)),
        };
        expect(systemWindows(mixed).get('crm')).toMatchObject({
            windows: ['After Patch Tuesday', 'Quarterly Saturday'],
            single: null,
        });
        const unassigned: Snapshot = {
            ...snapshot,
            hosts: snapshot.hosts.map((h) => (h.id === 'db-01' ? { ...h, patchWindow: null } : h)),
        };
        expect(systemWindows(unassigned).get('crm')).toMatchObject({ single: null, unassigned: 1 });
    });
});
