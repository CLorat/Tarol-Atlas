// The overview's figures, computed from the organisation and the three lists (pure, so it is tested without a server).
import type { OrganisationDetails, PeopleRow, SitesRow, SiteKind, TeamsRow } from './api';

/** What the overview shows: the organisation, its open sites by kind, and the to-dos of step 1. */
export interface Overview {
    readonly name: string | null;
    readonly description: string | null;
    readonly sites: number;
    readonly sitesByKind: readonly { readonly kind: SiteKind; readonly count: number }[];
    readonly teams: number;
    readonly people: number;
    /** Active teams without a lead: whom to call is unclear (a to-do, not a finding). */
    readonly teamsWithoutLead: readonly { readonly id: string; readonly name: string }[];
    /** Active teams without members. */
    readonly teamsWithoutMembers: readonly { readonly id: string; readonly name: string }[];
}

/** The overview of the organisation from its rows; closed sites, disbanded teams and people who left don't count. */
export function overview(
    organisation: OrganisationDetails | null,
    sites: readonly SitesRow[],
    teams: readonly TeamsRow[],
    people: readonly PeopleRow[],
): Overview {
    const open = sites.filter((s) => s.state === 'Open');
    const kinds = new Map<SiteKind, number>();
    for (const s of open) kinds.set(s.kind, (kinds.get(s.kind) ?? 0) + 1);
    const active = teams.filter((t) => t.state === 'Active');
    const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);
    return {
        name: organisation?.name ?? null,
        description: organisation?.description ?? null,
        sites: open.length,
        sitesByKind: [...kinds].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
        teams: active.length,
        people: people.filter((p) => p.state === 'Active').length,
        teamsWithoutLead: active
            .filter((t) => t.lead === null)
            .map((t) => ({ id: t.id, name: t.name }))
            .sort(byName),
        teamsWithoutMembers: active
            .filter((t) => t.members.length === 0)
            .map((t) => ({ id: t.id, name: t.name }))
            .sort(byName),
    };
}
