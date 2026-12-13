import { describe, expect, it } from 'vitest';
import { component, framework, host, hostId, link, signIn, system } from './fixture';
import type { Snapshot } from './landscape';
import { questionCounts, questionRows } from './questions';

// Open questions (D-52) on 2026-12-13: what the landscape doesn't say yet, the most important first.
const today = '2026-12-13';
const on = (c: ReturnType<typeof component>, h: string) => ({ ...c, host: hostId(h) });
const snapshot: Snapshot = {
    interfaces: [],
    systems: [
        system('shop', 'Webshop', 'Live', {
            team: 'payments',
            availability: 'VeryHigh',
            recoveryTime: 'Hour1',
            recoveryPoint: 'Minutes15',
            dataCategories: ['PersonalData'],
        }),
        system('wiki', 'Ads', 'Live', { recoveryTime: 'Day1' }),
        system('old', 'Intranet', 'Retired'),
    ],
    components: [
        on(component('shop-api', 'shop', 'Service', [['dotnet', '6']]), 'app-01'),
        component('wiki-web', 'wiki', 'Webapp'),
        component('shop-db', 'shop', 'Database'),
        component('gone', 'shop', 'Service', [], 'Decommissioned'),
        component('old-web', 'old', 'Webapp', [], 'Decommissioned'),
    ],
    frameworks: [
        framework('dotnet', '.NET', [
            ['6', '2024-11-12'],
            ['8', '2028-11-10'],
        ]),
    ],
    links: [
        { ...link('shop-api', 'shop-db', 'ReadsWrites'), purpose: 'orders' },
        { ...link('wiki-web', 'shop-api', 'Calls'), authentication: 'ApiAccount' },
        link('shop-api', 'gone', 'Calls'),
    ],
    accounts: [],
    certificates: [],
    vendors: [],
    sites: [],
    siteConnections: [],
    clientNetworks: [],
    segments: [],
    hosts: [
        host('app-01', null, 'Active', { site: 'fra' }),
        host('db-01', null, 'Active', { site: 'fra', segment: 'dmz' }),
        host('gone-01', null, 'Decommissioned'),
    ],
    identityProviders: [],
    signIns: [signIn('s1', 'shop', 'entra')],
    maintenanceWindows: [],
    regimes: [],
    retentions: [],
    teams: [],
    people: [],
    reviewCampaigns: [],
    notes: [],
    backups: [],
    networkDevices: [],
    haGroups: [],
    deviceConnections: [],
    subsystems: [],
    devices: [],
    wirelessNetworks: [],
};

describe('open questions', () => {
    const rows = questionRows(snapshot, today);
    const of = (q: string) => rows.filter((r) => r.question === q).map((r) => r.item);

    it('asks each question of what is in use, never of what is retired or decommissioned', () => {
        expect(of('systemOwner')).toEqual(['Ads']);
        expect(of('systemRecovery')).toEqual(['Ads']);
        expect(of('systemSignIn')).toEqual(['Ads']);
        // the Webshop's database first: its need is higher, whatever the names
        expect(of('componentHost')).toEqual(['Webshop/shop-db', 'Ads/wiki-web']);
        // a host without a segment; one at a site and in a segment has no question, a decommissioned one neither
        expect(of('hostPlace')).toEqual(['app-01']);
        // a link with authentication has none, nor one to a decommissioned component
        expect(of('linkAuthentication')).toEqual(['Webshop/shop-api → Webshop/shop-db']);
        expect(of('personalRetention')).toEqual(['Webshop']);
        expect(of('unsupportedMajor')).toEqual(['Webshop/shop-api']);
    });

    it('sorts each question by the highest protection need of what it serves', () => {
        // the Webshop's database (availability very high) before the wiki's web app
        expect(rows.filter((r) => r.question === 'componentHost').map((r) => r.need)).toEqual(['VeryHigh', 'Normal']);
    });

    it('offers the command that answers a line in place, with the row filled in', () => {
        const byId = new Map(rows.map((r) => [r.id, r]));
        expect(byId.get('componentHost:shop-db')?.fix).toEqual({
            command: 'assignComponentHost',
            ids: { component: 'shop-db' },
        });
        expect(byId.get('hostPlace:app-01')?.fix).toEqual({ command: 'assignHostSegment', ids: { host: 'app-01' } });
        // a link keeps its purpose when its authentication is set
        expect(byId.get('linkAuthentication:shop-api>shop-db')?.fix).toMatchObject({
            command: 'changeLink',
            fixed: { source: 'shop-api', kind: 'ReadsWrites' },
            from: { purpose: 'orders' },
        });
        expect(byId.get('personalRetention:shop/PersonalData')?.fix).toEqual({
            command: 'setDataRetention',
            fixed: { system: 'shop', category: 'PersonalData' },
        });
        // a migration has no one command
        expect(byId.get('unsupportedMajor:shop-api/dotnet/6')?.fix).toBeUndefined();
    });

    it('counts every question, an answered one as 0', () => {
        expect(questionCounts(rows)).toEqual({
            systemOwner: 1,
            componentHost: 2,
            hostPlace: 1,
            linkAuthentication: 1,
            systemRecovery: 1,
            personalRetention: 1,
            systemSignIn: 1,
            unsupportedMajor: 1,
        });
        expect(questionCounts([]).systemOwner).toBe(0);
    });
});
