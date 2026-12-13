import { asId } from '@clorat/tarol-client';
import { describe, expect, it } from 'vitest';
import type { BusinessAreasRow, BusinessProcessesRow, RequirementsRow, ScopeDetails, ScopesRow, SitesRow } from './api';
import { statement, undecided } from './scope';

// a fixed UUID per name, so the rows' ids are real ids (asId checks them)
const names: string[] = [];
const uuid = (name: string): string => {
    let i = names.indexOf(name);
    if (i < 0) i = names.push(name) - 1;
    return `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
};
const ofArea = (name: string) => asId<'BusinessArea'>(uuid(name));
const ofSite = (name: string) => asId<'Site'>(uuid(name));

const area = (
    name: string,
    kind: BusinessAreasRow['kind'] = 'Core',
    state: BusinessAreasRow['state'] = 'Active',
): BusinessAreasRow => ({
    id: uuid(name),
    name,
    kind,
    owner: 'o',
    head: null,
    state,
});
const site = (name: string, state: SitesRow['state'] = 'Open'): SitesRow => ({
    id: uuid(name),
    name,
    kind: 'Depot',
    address: null,
    owner: 'o',
    state,
    teamsSitesWhere: state !== 'Closed',
    disbandTeamOwnsNoSitesWhere: state !== 'Closed',
});
const process = (name: string, of: string, state: BusinessProcessesRow['state'] = 'Active'): BusinessProcessesRow => ({
    id: name,
    name,
    area: uuid(of),
    owner: 'o',
    sites: [],
    state,
    businessAreasProcessesWhere: state !== 'Retired',
    retireBusinessAreaNoActiveProcessesWhere: state !== 'Retired',
});
const requirement = (
    title: string,
    where: { areas?: string[]; sites?: string[] },
    addressed = true,
    state: RequirementsRow['state'] = 'InForce',
): RequirementsRow => ({
    id: title,
    title,
    party: 'p',
    source: 'Law',
    reference: null,
    addressed,
    owner: 'o',
    areas: (where.areas ?? []).map(uuid),
    sites: (where.sites ?? []).map(uuid),
    state,
    interestedPartiesRequirementsWhere: state === 'InForce',
    retireInterestedPartyNoActiveRequirementsWhere: state === 'InForce',
    partyName: 'Party',
});
const scope = (over: Partial<ScopeDetails> = {}): ScopeDetails => ({
    id: uuid('ISMS'),
    owner: asId<'Team'>(uuid('team')),
    name: 'ISMS',
    standard: 'Iso27001',
    statement: null,
    areas: [ofArea('Transport'), ofArea('IT')],
    sites: [ofSite('HAM')],
    excludedAreas: [{ area: ofArea('Garage'), reason: 'Contracted out' }],
    excludedSites: [{ site: ofSite('HAM-W'), reason: 'Garage only' }],
    interfaces: [],
    state: 'Active',
    ...over,
});
const areas = [
    area('Transport'),
    area('IT', 'Supporting'),
    area('Garage', 'Supporting'),
    area('Facility', 'Supporting'),
    area('Old', 'Core', 'Retired'),
];
const sites = [site('HAM'), site('HAM-W'), site('FRA'), site('OLD', 'Closed')];

describe('scope statement', () => {
    it('puts the areas in scope core first with their active processes, and what is out with its reason', () => {
        const s = statement(
            scope(),
            areas,
            [process('Line haul', 'Transport'), process('Gone', 'Transport', 'Retired')],
            sites,
            [],
        );
        expect(s.areasIn.map((a) => [a.name, a.processes])).toEqual([
            ['Transport', ['Line haul']],
            ['IT', []],
        ]);
        expect(s.areasOut.map((a) => [a.name, a.reason])).toEqual([['Garage', 'Contracted out']]);
        expect(s.sitesOut.map((x) => x.name)).toEqual(['HAM-W']);
    });

    it('lists active areas and open sites that are neither in nor out as undecided', () => {
        const s = statement(scope(), areas, [], sites, []);
        expect(s.undecided.map((x) => x.name)).toEqual(['Facility', 'FRA']);
    });

    it('takes in the requirements in force that apply to an area or site in scope, for an ISMS only the addressed ones', () => {
        const rs = [
            requirement('GDPR', { areas: ['IT'] }),
            requirement('At HAM', { sites: ['HAM'] }),
            requirement('ADR', { areas: ['Transport'] }, false),
            requirement('Garage only', { areas: ['Garage'] }),
            requirement('Withdrawn', { areas: ['IT'] }, true, 'Withdrawn'),
        ];
        expect(statement(scope(), areas, [], sites, rs).requirements.map((r) => r.title)).toEqual(['At HAM', 'GDPR']);
        expect(statement(scope({ standard: 'Gdp' }), areas, [], sites, rs).requirements.map((r) => r.title)).toEqual([
            'ADR',
            'At HAM',
            'GDPR',
        ]);
    });
});

describe('undecided', () => {
    it('lists, per active scope, the active areas and open sites it neither covers nor leaves out', () => {
        const row = (name: string, state: ScopesRow['state'] = 'Active'): ScopesRow => {
            const d = scope({ name, id: uuid(name), state });
            return { ...d, ownerName: 'o' };
        };
        const u = undecided([row('ISMS'), row('Old', 'Withdrawn')], areas, sites);
        expect(u.map((x) => `${x.scope.name}: ${x.item.kind} ${x.item.name}`)).toEqual([
            'ISMS: area Facility',
            'ISMS: site FRA',
        ]);
    });
});
