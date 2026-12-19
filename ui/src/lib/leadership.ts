// What is due and to do (ISO/IEC 27001 5.2, 5.3), from the server's due list and the policies and roles (pure, so it is
// tested without a server). The server decides what is due and what is to do (the model's findings at /api/due: D-13, D-18,
// D-28 for what is due, D-31 for the to-dos); the app only shows it, as due or as a to-do, never as a finding.
import type { PoliciesRow, TarolFindingsRow } from './api';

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
    'data-store-without-engine': 'todo',
    'host-without-segment': 'todo',
    'firewall-rule-any-any': 'todo',
    'wan-link-without-router': 'todo',
    'segment-without-router': 'todo',
    'vpn-without-encryption': 'todo',
    'vpn-without-mfa': 'todo',
    'vpn-without-roles': 'todo',
    'firewall-rule-serves-nothing': 'todo',
    'trunk-without-vlans': 'todo',
    'link-from-retired-equipment': 'todo',
    'link-to-retired-equipment': 'todo',
    'link-to-retired-host': 'todo',
    'link-to-retired-device': 'todo',
    'process-delivers-to-itself': 'todo',
    'device-maker-as-text': 'todo',
    'equipment-maker-as-text': 'todo',
    'application-maker-as-text': 'todo',
    'host-out-of-support': 'due',
    'host-support-ending': 'due',
    'framework-out-of-support': 'due',
    'framework-support-ending': 'due',
    'contract-notice-due': 'due',
    'contract-ran-out': 'due',
    // D-58 R-7: a role's access review
    'role-never-reviewed': 'due',
    'role-review-due': 'due',
    'firewall-rule-never-reviewed': 'due',
    'firewall-rule-review-due': 'due',
    'vpn-never-reviewed': 'due',
    'vpn-review-due': 'due',
    // D-81: a service account's rotation
    'account-never-rotated': 'due',
    'account-rotation-due': 'due',
    'team-without-lead': 'todo',
    'account-without-owner': 'todo',
    // D-84: a risk nobody has decided about
    'risk-without-decision': 'todo',
    'risk-reduced-by-nothing': 'todo',
    // D-86: a requirement's review on an asset
    'fulfilment-review-due': 'due',
    'fulfilment-not-met': 'todo',
    // D-83: assets without a type, or whose type behaves as another kind
    'host-without-type': 'todo',
    'equipment-without-type': 'todo',
    'data-store-without-type': 'todo',
    'account-without-type': 'todo',
    'data-store-type-mismatch': 'todo',
    'account-type-mismatch': 'todo',
    'application-used-by-account': 'todo',
    'role-without-owner': 'todo',
    'party-without-requirements': 'todo',
    'requirement-applies-nowhere': 'todo',
    'part-of-retired-system': 'todo',
    'cia-missing': 'todo',
    'units-counted-twice': 'todo',
    'system-without-vendor': 'todo',
    'cloud-host-without-vendor': 'todo',
    'vendor-without-dpa': 'todo',
    'host-on-retired-host': 'todo',
    'host-in-retired-cluster': 'todo',
    'cluster-manager-retired': 'todo',
    'interface-from-retired-device': 'todo',
    'interface-from-retired-application': 'todo',
    'interface-from-retired-data-store': 'todo',
    'interface-to-retired-device': 'todo',
    'interface-to-retired-application': 'todo',
    'interface-to-retired-data-store': 'todo',
    // D-80: personal data without what the GDPR asks of it
    'storage-without-legal-basis': 'todo',
    'processing-without-legal-basis': 'todo',
    'special-storage-without-purpose': 'todo',
    'special-processing-without-purpose': 'todo',
    'storage-without-retention': 'todo',
    // D-47: what the last GLPI sync found
    'glpi-differs': 'todo',
    'glpi-refused': 'todo',
    'glpi-change-done': 'todo',
};

/** The app's text key of every finding the server reports: `due.<code>` or `todo.<code>` (each needs a text in messages.ts). */
export const textKeys: readonly string[] = (Object.keys(kinds) as Code[]).map((c) => `${kinds[c]}.${c}`);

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
    BusinessProcess: '/processes',
    Host: '/hosts',
    Team: '/teams',
    ManagementRole: '/roles',
    InterestedParty: '/interested-parties',
    Requirement: '/requirements',
    TechnicalSystem: '/technical-systems',
    SystemNeed: '/system-needs',
    Interface: '/interfaces',
    Contract: '/contracts',
    Vendor: '/vendors',
    GlpiLink: '/glpi',
    Framework: '/frameworks',
    DataStorage: '/data-storage',
    DataProcessing: '/data-processing',
    Account: '/accounts',
    Risk: '/risk-register',
    Fulfilment: '/fulfilment',
    Equipment: '/equipment',
    Device: '/devices',
    DataStore: '/data-stores',
    Application: '/applications',
    NetworkLink: '/network-links',
    FirewallRule: '/firewall-rules',
    Vpn: '/vpns',
    WanLink: '/wan-links',
    Segment: '/segments',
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

/** The drafts waiting for their approval, by title (a to-do of the overview). */
export function drafts(
    policies: readonly PoliciesRow[],
): readonly { readonly id: string; readonly title: string; readonly approver: string | null }[] {
    return policies
        .filter((p) => p.state === 'Draft')
        .map((p) => ({ id: p.id, title: p.title, approver: p.approverName ?? null }))
        .sort((a, b) => a.title.localeCompare(b.title));
}
