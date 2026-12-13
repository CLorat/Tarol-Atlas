import { describe, expect, it } from 'vitest';
import type { BackupsRow } from './api';
import { backupRows, restoreTest, systemContinuity, yearBefore } from './continuity';
import { component, link, site, system } from './fixture';
import type { Snapshot } from './landscape';

const today = '2026-12-13';
const backup = (id: string, more: Partial<BackupsRow>): BackupsRow => ({
    id,
    scope: id,
    system: null,
    component: null,
    site: 'fra',
    vendor: null,
    frequency: 'Daily',
    retentionDays: 30,
    lastRestoreTest: '2026-06-01',
    state: 'Active',
    siteName: 'Frankfurt DC',
    ...more,
});
// the shop (RPO 15 min, RTO 1 h, no DR site) calls the CRM's database (RPO 1 day of its own): the database inherits 15 min
const snapshot: Snapshot = {
    teams: [],
    people: [],
    networkDevices: [],
    haGroups: [],
    deviceConnections: [],
    wirelessNetworks: [],
    subsystems: [],
    reviewCampaigns: [],
    devices: [],
    interfaces: [],
    accounts: [],
    certificates: [],
    vendors: [],
    regimes: [],
    retentions: [],
    hosts: [],
    segments: [],
    siteConnections: [],
    clientNetworks: [],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [],
    notes: [],
    frameworks: [],
    sites: [site('fra', 'DataCentre', { name: 'Frankfurt DC' }), site('ham', 'DataCentre', { name: 'Hamburg DC' })],
    systems: [
        system('shop', 'Webshop', 'Live', { recoveryTime: 'Hour1', recoveryPoint: 'Minutes15' }),
        system('crm', 'CRM', 'Live', {
            recoveryTime: 'Hour1',
            recoveryPoint: 'Day1',
            drSite: 'ham',
            drSiteName: 'Hamburg DC',
            standby: 'Warm',
            redundancy: 'ActivePassive',
        }),
        system('bi', 'Reporting', 'Live', { recoveryTime: 'Week1', recoveryPoint: 'Day1' }),
    ],
    components: [component('web', 'shop', 'Webapp'), component('db', 'crm', 'Database')],
    links: [link('web', 'db', 'ReadsWrites')],
    backups: [
        backup('shop-snap', { system: 'shop', frequency: 'Minutes15' }),
        backup('crm-dump', { component: 'db', frequency: 'Daily', lastRestoreTest: '2025-11-01' }),
        backup('bi-dump', { system: 'bi', frequency: 'Daily', lastRestoreTest: null }),
        backup('old', { system: 'bi', frequency: 'Monthly', state: 'Retired' }),
    ],
};

describe('backups against the recovery objectives (D-48)', () => {
    it('tells a restore test within 12 months from an older one and from none', () => {
        expect(yearBefore(today)).toBe('2025-12-13');
        expect([restoreTest('2026-01-01', today), restoreTest('2025-12-12', today), restoreTest(null, today)]).toEqual([
            'recent',
            'old',
            'never',
        ]);
    });

    it("sets a backup against the RPO of what it backs up: a component's is the one it inherits", () => {
        const rows = new Map(backupRows(snapshot, today).map((r) => [r.id, r]));
        expect(rows.get('shop-snap')).toMatchObject({ of: 'Webshop', rpo: 'Minutes15', tooRare: false });
        // the CRM's database is needed by the shop: its RPO is 15 min, a daily dump is too rare
        expect(rows.get('crm-dump')).toMatchObject({ of: 'CRM/db', systemId: 'crm', rpo: 'Minutes15', tooRare: true });
        expect(rows.get('bi-dump')).toMatchObject({ rpo: 'Day1', tooRare: false, restoreTest: 'never' });
        expect(rows.get('crm-dump')?.where).toBe('Frankfurt DC');
    });

    it("sums up a system: its backups and its components', the worst restore test, the gaps, the DR site", () => {
        const c = systemContinuity(snapshot, today);
        expect(c.get('crm')).toEqual({
            backups: 1,
            oldestRestoreTest: '2025-11-01',
            restoreTest: 'old',
            rpoGap: true,
            drSite: 'Hamburg DC',
            drSiteId: 'ham',
            standby: 'Warm',
            redundancy: 'ActivePassive',
            noDrForStrictRto: false,
        });
        // RTO 1 h and no DR site
        expect(c.get('shop')).toMatchObject({
            backups: 1,
            restoreTest: 'recent',
            rpoGap: false,
            noDrForStrictRto: true,
        });
        // the retired backup doesn't count; one never tested is the worst
        expect(c.get('bi')).toMatchObject({ backups: 1, restoreTest: 'never', noDrForStrictRto: false });
    });
});
