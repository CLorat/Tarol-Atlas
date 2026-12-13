// What is due and to do in leadership (ISO/IEC 27001 5.2, 5.3), from the server's due list and the policies and roles (pure,
// so it is tested without a server). The server decides what is due (the model's rules policy-review-due, D-13, and
// objective-due and management-review-due, D-18); the app
// only shows it, as due, never as a finding.
import type { ManagementRolesRow, PoliciesRow, TarolFindingsRow } from './api';

/** One item of the Due list: what to do, about which item, from the rule's values. */
export interface DueItem {
    readonly code: TarolFindingsRow['code'];
    readonly id: string;
    /** Where it opens: the item's page. */
    readonly href: string;
    readonly values: Readonly<Record<string, string>>;
}

const pages: Readonly<Record<TarolFindingsRow['aggregate'], string>> = {
    Policy: '/policies',
    Objective: '/objectives',
    ManagementReview: '/management-reviews',
};

/** The due list as the server answers it, each with the page of its item; the server's order (errors first) stays. */
export function due(rows: readonly TarolFindingsRow[]): readonly DueItem[] {
    return rows.map((r) => ({ code: r.code, id: r.id, href: `#${pages[r.aggregate]}/${r.id}`, values: r.values }));
}

/** What leadership shows on the overview. */
export interface Leadership {
    /** Policies in force. */
    readonly inForce: number;
    /** Drafts waiting for their approval, by title. */
    readonly drafts: readonly { readonly id: string; readonly title: string; readonly approver: string | null }[];
    /** Active roles nobody fills (no person and no team), by name. */
    readonly vacant: readonly { readonly id: string; readonly name: string }[];
    /** Active roles. */
    readonly roles: number;
}

export function leadership(policies: readonly PoliciesRow[], roles: readonly ManagementRolesRow[]): Leadership {
    const active = roles.filter((r) => r.state === 'Active');
    return {
        inForce: policies.filter((p) => p.state === 'InForce').length,
        drafts: policies
            .filter((p) => p.state === 'Draft')
            .map((p) => ({ id: p.id, title: p.title, approver: p.approverName ?? null }))
            .sort((a, b) => a.title.localeCompare(b.title)),
        vacant: active
            .filter((r) => r.person === null && r.team === null)
            .map((r) => ({ id: r.id, name: r.name }))
            .sort((a, b) => a.name.localeCompare(b.name)),
        roles: active.length,
    };
}
