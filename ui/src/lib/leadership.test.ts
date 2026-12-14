import { describe, expect, it } from 'vitest';
import type { ManagementRolesRow, PoliciesRow, TarolFindingsRow } from './api';
import { due, leadership } from './leadership';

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
const role = (name: string, state: ManagementRolesRow['state'] = 'Active'): ManagementRolesRow => ({
    id: name,
    name,
    requirements: [],
    state,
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
            { code: 'policy-review-due', id: 'p1', href: '#/policies/p1', values: { title: 'ISP' } },
            { code: 'objective-due', id: 'o1', href: '#/objectives/o1', values: { title: 'OTD' } },
            { code: 'management-review-due', id: 'r1', href: '#/management-reviews/r1', values: { title: 'MR 2027' } },
        ]);
    });
});

describe('leadership', () => {
    it('counts policies in force and lists drafts waiting for approval, by title', () => {
        const l = leadership(
            [
                policy('ISP', 'InForce'),
                policy('Supplier', 'Draft'),
                policy('Acceptable use', 'Draft'),
                policy('Old', 'Retired'),
            ],
            [],
        );
        expect(l.inForce).toBe(1);
        expect(l.drafts.map((d) => d.title)).toEqual(['Acceptable use', 'Supplier']);
    });

    it('counts the active roles', () => {
        expect(leadership([], [role('ISO'), role('DPO'), role('Old', 'Retired')]).roles).toBe(2);
    });
});
