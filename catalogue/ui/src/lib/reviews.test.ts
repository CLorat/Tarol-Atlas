import { describe, expect, it } from 'vitest';
import { emptySnapshot, system, team } from './fixture';
import type { Snapshot } from './landscape';
import { addMonths, campaignProgress, reviewDueRows, reviewInterval, systemsInScope } from './reviews';
import type { ReviewCampaignsRow } from './api';

const today = '2026-12-13';
const campaign = (id: string, due: string, state: ReviewCampaignsRow['state'] = 'Open'): ReviewCampaignsRow => ({
    id,
    name: id,
    team: 'security',
    startedOn: '2026-12-01',
    due,
    scopeEnvironment: 'Production',
    scopeTeam: null,
    state,
});
const snapshot: Snapshot = {
    ...emptySnapshot,
    teams: [
        { ...team('pay'), name: 'Payments' },
        { ...team('crm'), name: 'CRM' },
    ],
    reviewCampaigns: [campaign('y2027', '2027-03-31'), campaign('late', '2026-12-01')],
    systems: [
        system('shop', 'Webshop', 'Live', {
            team: 'pay',
            availability: 'VeryHigh',
            reviewCampaign: 'y2027',
            reviewStatus: 'Confirmed',
            lastReviewedOn: '2026-12-02',
        }),
        system('erp', 'ERP', 'Live', {
            team: 'pay',
            reviewCampaign: 'y2027',
            reviewStatus: 'Pending',
            underReview: true,
        }),
        system('crm', 'CRM', 'Live', {
            team: 'crm',
            reviewCampaign: 'late',
            reviewStatus: 'Pending',
            lastReviewedOn: '2025-11-30',
        }),
        system('hr', 'HR', 'Live', {
            team: 'crm',
            reviewCampaign: 'y2027',
            reviewStatus: 'NotMine',
            lastReviewedOn: '2026-01-10',
        }),
        system('test', 'CRM Test', 'Live', { team: 'crm', environment: 'QaTest' }),
        system('old', 'Intranet', 'Retired'),
        system('new', 'New CRM', 'Planned', { team: 'crm' }),
    ],
};

describe('reviews', () => {
    it('reviews every 6 months where a protection need is very high, else every 12', () => {
        expect(reviewInterval({ confidentiality: 'High', integrity: 'High', availability: 'VeryHigh' })).toBe(6);
        expect(reviewInterval({ confidentiality: 'High', integrity: 'Normal', availability: 'High' })).toBe(12);
        expect(addMonths('2026-08-31', 6)).toBe('2027-02-28');
        expect(addMonths('2026-12-13', 12)).toBe('2027-12-13');
    });

    it('gives the next review due after the last confirmation, or now when never confirmed', () => {
        const rows = new Map(reviewDueRows(snapshot, today).map((r) => [r.id, r]));
        expect(rows.get('shop')).toMatchObject({
            interval: 6,
            nextDue: '2027-06-02',
            due: 'ok',
            team: 'Payments',
            status: 'Confirmed',
        });
        expect(rows.get('erp')).toMatchObject({ nextDue: null, due: 'never', campaign: 'y2027' });
        expect(rows.get('crm')).toMatchObject({ nextDue: '2026-11-30', due: 'overdue' });
        expect(rows.get('hr')).toMatchObject({ nextDue: '2027-01-10', due: 'due' });
        expect(rows.has('old')).toBe(false);
    });

    it("counts a campaign's answers per team, late when waiting after its due day", () => {
        expect(campaignProgress(snapshot, 'y2027', today)).toEqual([
            { team: 'Payments', systems: 2, waiting: 1, confirmed: 1, notMine: 0, notReviewed: 0, late: false },
            { team: 'CRM', systems: 1, waiting: 0, confirmed: 0, notMine: 1, notReviewed: 0, late: false },
        ]);
        expect(campaignProgress(snapshot, 'late', today)).toEqual([
            { team: 'CRM', systems: 1, waiting: 1, confirmed: 0, notMine: 0, notReviewed: 0, late: true },
        ]);
    });

    it('picks the live systems of an environment and a team', () => {
        expect(systemsInScope(snapshot, null, null).map((x) => x.name)).toEqual([
            'CRM',
            'CRM Test',
            'ERP',
            'HR',
            'Webshop',
        ]);
        expect(systemsInScope(snapshot, 'Production', 'crm').map((x) => x.name)).toEqual(['CRM', 'HR']);
    });
});
