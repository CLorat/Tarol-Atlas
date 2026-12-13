import type { Translate } from '@clorat/tarol-design';
import { describe, expect, it } from 'vitest';
import { dueFor, dueIn, dueItems, horizonsOf } from './due';
import { appEn } from './messages';
import {
    account,
    certificate,
    component,
    framework,
    host,
    hostId,
    maintenanceWindow,
    system,
    team,
    vendor,
} from './fixture';
import type { BackupsRow } from './api';
import type { Snapshot } from './landscape';

const backup = (id: string, more: Partial<BackupsRow>): BackupsRow => ({
    id,
    scope: 'Full',
    system: null,
    component: null,
    site: 'fra1',
    vendor: null,
    frequency: 'Daily',
    retentionDays: 30,
    lastRestoreTest: null,
    state: 'Active',
    ...more,
});

// The Due inbox (D-51) on 2026-12-12 (a Saturday): what comes due, by date, with whose it is and what to do.
const today = '2026-12-12';
const snapshot: Snapshot = {
    interfaces: [],
    systems: [
        system('shop', 'Webshop', 'Live', { team: 'payments' }),
        system('erp', 'ERP', 'Live', { team: 'finance' }),
    ],
    components: [
        { ...component('api', 'shop', 'Service', [['dotnet', '6']]), host: hostId('app-01') },
        component('core', 'erp', 'Service', [['dotnet', '6']]),
        component('old', 'erp', 'Service', [['java', '8']], 'Decommissioned'),
    ],
    frameworks: [
        framework('dotnet', '.NET', [
            ['6', '2024-11-12'],
            ['8', '2026-11-10'],
        ]),
        framework('java', 'Java', [['8', '2026-12-31']]),
        { ...framework('ubuntu', 'Ubuntu', [['20.04', '2025-05-31']]), category: 'OperatingSystem' },
    ],
    links: [],
    accounts: [
        account('svc-shop', 'shop', 'Service', { team: 'payments', rotatedOn: '2026-10-01', rotationDays: 90 }),
        // no rotation period: nothing comes due; disabled: not in use
        account('svc-none', 'shop', 'Service', { rotatedOn: '2026-10-01' }),
        account('svc-off', 'shop', 'Service', { rotatedOn: '2026-01-01', rotationDays: 30, state: 'Disabled' }),
    ],
    certificates: [
        certificate('shop.example', '2027-01-05', ['api'], { team: 'platform' }),
        certificate('gone.example', '2026-12-20', [], { state: 'Withdrawn' }),
    ],
    vendors: [
        vendor('Payflow', ['SaasProvider'], { team: 'payments', contractEnds: '2027-06-30', notice: '4m' }),
        vendor('Nobody', ['Maker'], { contractEnds: '2027-01-31' }),
    ],
    sites: [],
    siteConnections: [],
    clientNetworks: [],
    segments: [],
    hosts: [host('app-01', ['ubuntu', '20.04'], 'Active', { team: 'platform', patchWindow: 'tue' })],
    identityProviders: [],
    signIns: [],
    maintenanceWindows: [maintenanceWindow('tue', { name: 'Tuesday night', team: 'operations' })],
    regimes: [],
    retentions: [],
    teams: [team('payments', 'Payments'), team('finance', 'Finance IT'), team('platform', 'Platform')],
    people: [],
    reviewCampaigns: [],
    networkDevices: [],
    haGroups: [],
    deviceConnections: [],
    notes: [],
    backups: [
        backup('bk-api', { component: 'api', scope: 'Database', lastRestoreTest: '2026-02-01' }),
        // never tested: no date (the Backups list shows it); retired: not in use
        backup('bk-never', { system: 'erp', scope: 'Files' }),
        backup('bk-old', { system: 'erp', scope: 'Files', lastRestoreTest: '2020-01-01', state: 'Retired' }),
    ],
    subsystems: [],
    wirelessNetworks: [],
    devices: [],
};

describe('due', () => {
    const items = dueItems(snapshot, today);
    const byId = new Map(items.map((i) => [i.id, i]));

    it('lists what comes due, by date, what has passed first', () => {
        expect(items.map((i) => [i.when, i.id])).toEqual([
            ['2024-11-12', 'support:dotnet/6'],
            ['2025-05-31', 'support:ubuntu/20.04'],
            ['2026-12-15', 'patch:tue'],
            ['2026-12-30', 'credential:svc-shop'],
            ['2027-01-05', 'certificate:shop.example'],
            ['2027-02-01', 'restore:bk-api'],
            ['2027-02-28', 'contract:Payflow'],
        ]);
    });

    it('says what to do, whose it is and what it concerns', () => {
        expect(byId.get('certificate:shop.example')).toMatchObject({
            action: 'renew',
            owners: ['Platform'],
            concerns: ['Webshop/api'],
            days: 24,
        });
        expect(byId.get('credential:svc-shop')).toMatchObject({ action: 'rotate', concerns: ['Webshop'] });
        // a major: the owners of the systems on it and of the hosts running it
        expect(byId.get('support:dotnet/6')).toMatchObject({
            action: 'planMigration',
            owners: ['Finance IT', 'Payments'],
            concerns: ['ERP/core', 'Webshop/api'],
        });
        expect(byId.get('support:ubuntu/20.04')?.owners).toEqual(['Platform']);
        // the last day to give notice: four months before the end
        expect(byId.get('contract:Payflow')).toMatchObject({ action: 'decideContract', when: '2027-02-28' });
        expect(byId.get('patch:tue')).toMatchObject({ time: '22:00–02:00', concerns: ['app-01'] });
        // a restore test: 12 months after the last one, the team of the system the backup belongs to
        expect(byId.get('restore:bk-api')).toMatchObject({
            action: 'testRestore',
            what: 'Webshop/api (Database)',
            owners: ['Payments'],
            concerns: ['Webshop'],
            href: '#/backups/bk-api',
        });
    });

    it('leaves out what is not in use or has no date', () => {
        // a withdrawn certificate, a disabled account, an account without a period, a major nobody uses, a contract
        // without a notice period, a backup never tested, a retired backup
        expect(
            [...byId.keys()].some((id) => /gone|svc-off|svc-none|java|dotnet\/8|Nobody|bk-never|bk-old/.test(id)),
        ).toBe(false);
    });

    it('files each line under the horizons it falls within, what has passed in every one', () => {
        expect(horizonsOf(byId.get('support:dotnet/6') ?? items[0]!)).toEqual(['30', '90', '365']);
        expect(horizonsOf(byId.get('contract:Payflow') ?? items[0]!)).toEqual(['90', '365']);
        expect(horizonsOf({ ...items[0]!, days: 400 })).toEqual(['later']);
    });

    it('gives a person their lines: "Due for me"', () => {
        expect(dueFor(items, new Set(['payments'])).map((i) => i.id)).toEqual([
            'support:dotnet/6',
            'credential:svc-shop',
            'restore:bk-api',
            'contract:Payflow',
        ]);
    });
});

describe('how far off a line is', () => {
    const t: Translate = (key, params) =>
        (appEn[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k] ?? ''));
    it('says today, in days ahead and days ago', () => {
        expect([0, 1, 3, -1, -2].map((d) => dueIn(t, d))).toEqual([
            'today',
            'in 1 day',
            'in 3 days',
            '1 day ago',
            '2 days ago',
        ]);
    });
});
