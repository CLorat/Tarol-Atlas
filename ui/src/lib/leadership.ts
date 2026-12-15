// What is due and to do (ISO/IEC 27001 5.2, 5.3), from the server's due list and the policies and roles (pure, so it is
// tested without a server). The server decides what is due and what is to do (the model's findings at /api/due: D-13, D-18,
// D-28 for what is due, D-31 for the to-dos); the app only shows it, as due or as a to-do, never as a finding.
import type { ManagementRolesRow, PoliciesRow, TarolFindingsRow } from './api';

type Code = TarolFindingsRow['code'];

/**
 * What each of the server's findings is to the app (D-31): *due* once a day has come (a review, an evaluation, the end of
 * support), shown in the Due list and on the overview; a *to-do* when something is missing or left over, shown on the
 * overview only. A new finding fails the typecheck until it is sorted in here.
 */
const kinds: Readonly<Record<Code, 'due' | 'todo'>> = {
    'policy-review-due': 'due',
    'objective-due': 'due',
    'management-review-due': 'due',
    'host-out-of-support': 'due',
    'host-support-ending': 'due',
    'team-without-lead': 'todo',
    'party-without-requirements': 'todo',
    'requirement-applies-nowhere': 'todo',
    'part-of-retired-system': 'todo',
    'host-on-retired-host': 'todo',
    'interface-from-retired-device': 'todo',
    'interface-from-retired-app': 'todo',
    'interface-from-retired-store': 'todo',
    'interface-to-retired-device': 'todo',
    'interface-to-retired-app': 'todo',
    'interface-to-retired-store': 'todo',
};

/** The codes the Due list asks the server for: only what is due, no to-dos. */
export const dueCodes: readonly Code[] = (Object.keys(kinds) as Code[]).filter((c) => kinds[c] === 'due');

/** One item of the Due list or of the overview's to-dos: what to do, about which item, from the rule's values. */
export interface DueItem {
    readonly code: Code;
    /** The app's text for it: `due.<code>` or `todo.<code>`. */
    readonly text: string;
    readonly id: string;
    /** Where it opens: the item's page. */
    readonly href: string;
    readonly values: Readonly<Record<string, string>>;
}

const pages: Readonly<Record<TarolFindingsRow['aggregate'], string>> = {
    Policy: '/policies',
    Objective: '/objectives',
    ManagementReview: '/management-reviews',
    Host: '/hosts',
    Team: '/teams',
    InterestedParty: '/interested-parties',
    Requirement: '/requirements',
    TechnicalSystem: '/technical-systems',
    Interface: '/interfaces',
};

const item = (r: TarolFindingsRow): DueItem => ({
    code: r.code,
    text: `${kinds[r.code]}.${r.code}`,
    id: r.id,
    href: `#${pages[r.aggregate]}/${r.id}`,
    values: r.values,
});

/** What is due, as the server answers it, each with the page of its item; the server's order (errors first) stays. */
export function due(rows: readonly TarolFindingsRow[]): readonly DueItem[] {
    return rows.filter((r) => kinds[r.code] === 'due').map(item);
}

/** What the server says is to do (D-31), each with the page of its item, in the server's order. */
export function toDos(rows: readonly TarolFindingsRow[]): readonly DueItem[] {
    return rows.filter((r) => kinds[r.code] === 'todo').map(item);
}

/** What leadership shows on the overview. */
export interface Leadership {
    /** Policies in force. */
    readonly inForce: number;
    /** Drafts waiting for their approval, by title. */
    readonly drafts: readonly { readonly id: string; readonly title: string; readonly approver: string | null }[];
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
        roles: active.length,
    };
}
