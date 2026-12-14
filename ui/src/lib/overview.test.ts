import { describe, expect, it } from 'vitest';
import type { PeopleRow, SiteCategoriesRow, SitesRow, TeamsRow } from './api';
import { overview } from './overview';

const category = (name: string, state: SiteCategoriesRow['state'] = 'Active'): SiteCategoriesRow => ({
    id: name,
    name,
    state,
});
const site = (name: string, categories: string[], state: SitesRow['state'] = 'Open'): SitesRow => ({
    id: name,
    name,
    categories,
    address: null,
    owner: 'facility',
    state,
    siteCategoriesSitesWhere: state !== 'Closed',
    teamsSitesWhere: state !== 'Closed',
    disbandTeamOwnsNoSitesWhere: state !== 'Closed',
});
const team = (name: string, lead: string | null, members: string[], state: TeamsRow['state'] = 'Active'): TeamsRow => ({
    id: name,
    name,
    lead,
    mail: null,
    chat: null,
    phone: null,
    onCall: null,
    onCallSchedule: null,
    members,
    state,
    sites: 0,
});
const person = (name: string, state: PeopleRow['state'] = 'Active'): PeopleRow => ({
    id: name,
    name,
    jobTitle: null,
    mail: null,
    phone: null,
    login: null,
    state,
});

describe('overview', () => {
    it('counts open sites by category, most first, and leaves closed ones out', () => {
        const o = overview(
            null,
            [
                site('HAM', ['Depot', 'Office']),
                site('FRA', ['Depot']),
                site('HAM-2', ['Warehouse', 'Office']),
                site('OLD', ['Depot'], 'Closed'),
            ],
            [],
            [],
            [
                category('Depot'),
                category('Office'),
                category('Warehouse'),
                category('Garage'),
                category('Gone', 'Retired'),
            ],
        );
        expect(o.sites).toBe(3);
        expect(o.sitesByCategory.map((c) => [c.name, c.count])).toEqual([
            ['Depot', 2],
            ['Office', 2],
            ['Warehouse', 1],
        ]);
    });

    it('lists active teams without a lead or without members as to-dos, by name', () => {
        const o = overview(
            null,
            [],
            [
                team('IT', null, ['a']),
                team('HR', null, []),
                team('Garage', 'ole', ['ole']),
                team('Old', null, [], 'Disbanded'),
            ],
            [person('ole'), person('ada', 'Left')],
        );
        expect(o.teams).toBe(3);
        expect(o.people).toBe(1);
        expect(o.teamsWithoutLead.map((t) => t.name)).toEqual(['HR', 'IT']);
        expect(o.teamsWithoutMembers.map((t) => t.name)).toEqual(['HR']);
    });

    it("takes the organisation's name and description, and none before it is described", () => {
        expect(overview(null, [], [], []).name).toBeNull();
        const o = overview(
            {
                id: 't',
                name: 'Nordwind',
                legalName: null,
                registerEntry: null,
                description: 'Logistics',
                website: null,
            },
            [],
            [],
            [],
        );
        expect([o.name, o.description]).toEqual(['Nordwind', 'Logistics']);
    });
});
