import { translator } from '@clorat/tarol-design';
import { describe, expect, it } from 'vitest';
import type { RegimesRow, ReviewCampaignsRow } from './api';
import { component, emptySnapshot, host, hostId, system, team } from './fixture';
import type { Snapshot } from './landscape';
import { appEn } from './messages';
import { campaignReport, continuityReport, protectionReport, tableCsv, type Report } from './reports';
import { en } from './tarol/messages';

const t = translator(appEn, en);

const regime = (id: string, name: string): RegimesRow => ({
    id,
    name,
    team: 'sec',
    description: null,
    state: 'Active',
    teamName: 'Security',
});
const campaign: ReviewCampaignsRow = {
    id: 'y2027',
    name: 'Yearly review 2027',
    team: 'sec',
    teamName: 'Security',
    startedOn: '2026-12-01',
    due: '2027-03-31',
    scopeEnvironment: 'Production',
    scopeTeam: null,
    state: 'Open',
};

// The shop is very high and under GDPR, runs on two hosts in Frankfurt; the ERP on one host in Frankfurt and one in
// Hamburg; the wiki has no objectives and no classification; the old intranet is retired and left out.
const s: Snapshot = {
    ...emptySnapshot,
    teams: [team('pay', 'Payments'), team('ops', 'Platform')],
    regimes: [regime('gdpr', 'GDPR')],
    reviewCampaigns: [campaign],
    systems: [
        system('shop', 'Webshop', 'Live', {
            team: 'pay',
            teamName: 'Payments',
            availability: 'VeryHigh',
            dataClassification: 'Confidential',
            regimes: ['gdpr'],
            recoveryTime: 'Hour1',
            recoveryPoint: 'Minutes15',
            reviewCampaign: 'y2027',
            reviewStatus: 'Confirmed',
            lastReviewedOn: '2026-12-02',
            lastReviewedBy: 'CORP\\ada',
        }),
        system('erp', 'ERP', 'Live', {
            team: 'pay',
            teamName: 'Payments',
            integrity: 'High',
            dataClassification: 'Internal',
            recoveryTime: 'Hours4',
            recoveryPoint: 'Hour1',
            reviewCampaign: 'y2027',
            reviewStatus: 'NotMine',
            declineReason: 'Finance answers it',
        }),
        system('wiki', 'Wiki', 'Live', { team: 'ops', teamName: 'Platform' }),
        system('intranet', 'Intranet', 'Retired', { team: 'ops', teamName: 'Platform' }),
    ],
    components: [
        { ...component('shop-api', 'shop', 'Service'), host: hostId('web-1') },
        { ...component('shop-db', 'shop', 'Database'), host: hostId('db-1') },
        { ...component('erp-app', 'erp', 'Service'), host: hostId('db-1') },
        { ...component('erp-dr', 'erp', 'Service'), host: hostId('ham-1') },
        { ...component('erp-old', 'erp', 'Service', [], 'Decommissioned'), host: hostId('muc-1') },
    ],
    hosts: [
        host('web-1', null, 'Active', { siteName: 'Frankfurt' }),
        host('db-1', null, 'Active', { siteName: 'Frankfurt' }),
        host('ham-1', null, 'Active', { siteName: 'Hamburg' }),
        host('muc-1', null, 'Active', { siteName: 'Munich' }),
    ],
    people: [
        {
            id: 'p-ada',
            name: 'Ada',
            mail: null,
            phone: null,
            identityProvider: null,
            login: 'CORP\\ada',
            state: 'Active',
        },
    ],
};

const table = (r: Report, key: string) => {
    const found = r.tables.find((x) => x.key === key);
    if (!found) throw new Error(key);
    return found;
};
const fact = (r: Report, label: string): string | undefined => r.facts.find((f) => f.label === label)?.value;

describe('protection and compliance', () => {
    const r = protectionReport(s, t);

    it('counts the live systems only, with their highest need, classification and regimes', () => {
        expect(fact(r, 'Live systems')).toBe('3');
        expect(fact(r, 'Very high on any need')).toBe('1 of 3');
        expect(fact(r, 'Data classified')).toBe('2 of 3');
        expect(fact(r, 'Under a regime')).toBe('1 of 3');
    });

    it('splits the needs per owner team', () => {
        expect(table(r, 'protection-by-team').rows).toEqual([
            ['Payments', '1', '1', '0', '2 of 2', '1 of 2'],
            ['Platform', '0', '0', '1', '0 of 1', '0 of 1'],
        ]);
    });

    it('lists each regime with its live systems, and the systems strictest first', () => {
        expect(table(r, 'protection-regimes').rows).toEqual([['GDPR', 'Security', '1', 'Webshop']]);
        expect(table(r, 'protection-systems').rows.map((x) => x[0])).toEqual(['Webshop', 'ERP', 'Wiki']);
        expect(table(r, 'protection-systems').rows[2]?.[6]).toBe('not classified');
    });
});

describe('continuity', () => {
    const r = continuityReport(s, t);

    it('counts agreed objectives and systems running in one site', () => {
        expect(fact(r, 'RTO agreed')).toBe('2 of 3');
        expect(fact(r, 'Running in one site')).toBe('1 of 3');
    });

    it('lists the systems strictest RTO first, with the hosts and sites of their active components', () => {
        expect(table(r, 'continuity-systems').rows).toEqual([
            ['Webshop', 'Payments', 'Very high', '1 h', '15 min', 'db-1, web-1', 'Frankfurt', 'yes'],
            ['ERP', 'Payments', 'Normal', '4 h', '1 h', 'db-1, ham-1', 'Frankfurt, Hamburg', ''],
            ['Wiki', 'Platform', 'Normal', 'not agreed', 'not agreed', '', '', ''],
        ]);
        expect(table(r, 'continuity-tiers').rows.map((x) => x[0])).toEqual(['1 h', '4 h', 'not agreed']);
    });

    it('says what it cannot show yet', () => {
        expect(r.notes).toHaveLength(1);
    });
});

describe('review result', () => {
    it("shows each system's answer, who confirmed and why one was handed back", () => {
        const r = campaignReport(s, t, 'y2027', '2026-12-13');
        expect(r?.title).toBe('Review result: Yearly review 2027');
        expect(r && fact(r, 'Still right')).toBe('1 of 2');
        expect(r && table(r, 'review-systems').rows).toEqual([
            ['ERP', 'Payments', 'Not mine', '', '', 'Finance answers it'],
            ['Webshop', 'Payments', 'Still right', 'Ada', '2026-12-02', ''],
        ]);
    });

    it('is nothing for an unknown campaign', () => {
        expect(campaignReport(s, t, 'nope', '2026-12-13')).toBeNull();
    });
});

describe('CSV', () => {
    it('writes a table with its headers, a formula-like cell as text', () => {
        const csv = tableCsv({ key: 'x', title: 'X', headers: ['Name', 'Count'], rows: [['=1+1', '2']] });
        expect(csv.split('\r\n')[0]).toBe('Name,Count');
        expect(csv.split('\r\n')[1]).toBe("'=1+1,2");
    });
});
