import { describe, expect, it } from 'vitest';
import type { PoliciesRow, TarolFindingsRow } from './api';
import { drafts, due, dueCodes, textKeys, toDos } from './leadership';
import { appEn } from './messages';

const policy = (title: string, state: PoliciesRow['state'], approverName = 'Henrike'): PoliciesRow => ({
    id: title,
    title,
    owner: 'c',
    approver: 'h',
    approvedVersion: state === 'Draft' ? null : '1.0',
    approvedOn: state === 'Draft' ? null : '2026-01-01',
    reviewDays: 365,
    requirements: [],
    areas: [],
    sites: [],
    state,
    approverName,
});
describe('due', () => {
    it("opens each item's page and keeps the server's order and values", () => {
        const rows: TarolFindingsRow[] = [
            { code: 'policy-review-due', severity: 'Warning', aggregate: 'Policy', id: 'p1', values: { title: 'ISP' } },
            { code: 'objective-due', severity: 'Warning', aggregate: 'Objective', id: 'o1', values: { title: 'OTD' } },
            {
                code: 'management-review-due',
                severity: 'Warning',
                aggregate: 'ManagementReview',
                id: 'r1',
                values: { title: 'MR 2027' },
            },
        ];
        expect(due(rows)).toEqual([
            {
                code: 'policy-review-due',
                text: 'due.policy-review-due',
                id: 'p1',
                href: '#/policies/p1',
                values: { title: 'ISP' },
            },
            {
                code: 'objective-due',
                text: 'due.objective-due',
                id: 'o1',
                href: '#/objectives/o1',
                values: { title: 'OTD' },
            },
            {
                code: 'management-review-due',
                text: 'due.management-review-due',
                id: 'r1',
                href: '#/management-reviews/r1',
                values: { title: 'MR 2027' },
            },
        ]);
    });
});

// D-31: the server's to-dos go to the overview, never to the Due list
describe('to-dos', () => {
    const rows: TarolFindingsRow[] = [
        { code: 'host-support-ending', severity: 'Info', aggregate: 'Host', id: 'h1', values: { name: 'wms-db-01' } },
        { code: 'team-without-lead', severity: 'Info', aggregate: 'Team', id: 't1', values: { name: 'Facility' } },
        {
            code: 'interface-to-retired-data-store',
            severity: 'Info',
            aggregate: 'Interface',
            id: 'i1',
            values: { name: 'TMS core to its database', component: 'TMS database' },
        },
    ];

    it('keeps the to-dos out of what is due, and what is due out of the to-dos', () => {
        expect(due(rows).map((d) => d.code)).toEqual(['host-support-ending']);
        expect(toDos(rows).map((d) => d.code)).toEqual(['team-without-lead', 'interface-to-retired-data-store']);
    });

    it("opens each to-do's item with the app's to-do text", () => {
        expect(toDos(rows)[1]).toEqual({
            code: 'interface-to-retired-data-store',
            text: 'todo.interface-to-retired-data-store',
            id: 'i1',
            href: '#/interfaces/i1',
            values: { name: 'TMS core to its database', component: 'TMS database' },
        });
    });

    it('asks the server only for what is due on the Due list', () => {
        expect([...dueCodes].sort()).toEqual([
            'account-never-rotated',
            'account-rotation-due',
            'contract-notice-due',
            'contract-ran-out',
            'firewall-rule-never-reviewed',
            'firewall-rule-review-due',
            'framework-out-of-support',
            'framework-support-ending',
            'fulfilment-review-due',
            'host-out-of-support',
            'host-support-ending',
            'management-review-due',
            'objective-due',
            'policy-review-due',
            'role-never-reviewed',
            'role-review-due',
            'vpn-never-reviewed',
            'vpn-review-due',
        ]);
    });
});

describe('drafts', () => {
    it('lists drafts waiting for approval, by title', () => {
        const d = drafts([
            policy('ISP', 'InForce'),
            policy('Supplier', 'Draft'),
            policy('Acceptable use', 'Draft'),
            policy('Old', 'Retired'),
        ]);
        expect(d.map((x) => x.title)).toEqual(['Acceptable use', 'Supplier']);
    });
});

// a finding without its text showed "Something went wrong" on the overview (process-delivers-to-itself, D-89)
describe('texts', () => {
    it('has a text for every due item and to-do the server reports', () => {
        expect(textKeys.filter((key) => !(key in appEn))).toEqual([]);
    });
});
