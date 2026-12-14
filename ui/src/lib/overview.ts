// The overview's figures, computed from the organisation and its lists (pure, so it is tested without a server).
import type { OrganisationDetails, PeopleRow, SiteCategoriesRow, SitesRow, TeamsRow } from './api';

/** What the overview shows: the organisation, its open sites by category (D-20), and the to-dos of step 1. */
export interface Overview {
    readonly name: string | null;
    readonly description: string | null;
    readonly sites: number;
    /** Open sites per site category in use; a site used as several counts in each, so the counts may add up to more. */
    readonly sitesByCategory: readonly { readonly id: string; readonly name: string; readonly count: number }[];
    readonly teams: number;
    readonly people: number;
    /** Active teams without a lead: whom to call is unclear (a to-do, not a finding). */
    readonly teamsWithoutLead: readonly { readonly id: string; readonly name: string }[];
    /** Active teams without members. */
    readonly teamsWithoutMembers: readonly { readonly id: string; readonly name: string }[];
}

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

/** The overview of the organisation from its rows; closed sites, disbanded teams and people who left don't count. */
export function overview(
    organisation: OrganisationDetails | null,
    sites: readonly SitesRow[],
    teams: readonly TeamsRow[],
    people: readonly PeopleRow[],
    categories: readonly SiteCategoriesRow[] = [],
): Overview {
    const open = sites.filter((s) => s.state === 'Open');
    const active = teams.filter((t) => t.state === 'Active');
    return {
        name: organisation?.name ?? null,
        description: organisation?.description ?? null,
        sites: open.length,
        sitesByCategory: categories
            .filter((c) => c.state === 'Active')
            .map((c) => ({ id: c.id, name: c.name, count: open.filter((s) => s.categories.includes(c.id)).length }))
            .filter((c) => c.count > 0)
            .sort((a, b) => b.count - a.count || byName(a, b)),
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
