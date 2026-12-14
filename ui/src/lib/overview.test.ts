import { describe, expect, it } from 'vitest';
import type { SiteCategoriesRow, SitesRow, TeamsRow } from './api';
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
const team = (name: string, lead: string | null, state: TeamsRow['state'] = 'Active'): TeamsRow => ({
    id: name,
    name,
    lead,
    mail: null,
    chat: null,
    phone: null,
    onCall: null,
    onCallSchedule: null,
    state,
    sites: 0,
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

    it('lists active teams no role leads as to-dos, by name', () => {
        const o = overview(
            null,
            [],
            [team('IT', null), team('HR', null), team('Garage', 'head-of-garage'), team('Old', null, 'Disbanded')],
        );
        expect(o.teams).toBe(3);
        expect(o.teamsWithoutLead.map((t) => t.name)).toEqual(['HR', 'IT']);
    });

    it("takes the organisation's name and description, and none before it is described", () => {
        expect(overview(null, [], []).name).toBeNull();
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
