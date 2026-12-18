import { asId } from '@clorat/tarol-client';
import { describe, expect, it } from 'vitest';
import type {
    BusinessAreasRow,
    BusinessProcessesRow,
    RegimesRow,
    RequirementsRow,
    ScopeDetails,
    ScopesRow,
    SitesRow,
    SpacesRow,
    SystemNeedsRow,
    TechnicalSystemsRow,
} from './api';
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

const area = (name: string, state: BusinessAreasRow['state'] = 'Active'): BusinessAreasRow => ({
    id: uuid(name),
    name,
    domains: [],
    owner: 'o',
    state,
});
const site = (name: string, state: SitesRow['state'] = 'Open'): SitesRow => ({
    id: uuid(name),
    name,
    categories: [],
    address: null,
    owner: 'o',
    state,
    siteCategoriesSitesWhere: state !== 'Closed',
    teamsSitesWhere: state !== 'Closed',
    disbandTeamOwnsNoSitesWhere: state !== 'Closed',
});
const process = (
    name: string,
    of: string,
    state: BusinessProcessesRow['state'] = 'Active',
    regimes: string[] = [],
): BusinessProcessesRow => ({
    id: name,
    name,
    kind: 'ValueCreating',
    domains: [],
    area: uuid(of),
    owner: 'o',
    sites: [],
    regimes: regimes.map(uuid),
    deliversTo: [],
    state,
    businessDomainsProcessesWhere: state !== 'Retired',
    businessAreasProcessesWhere: state !== 'Retired',
    regimesProcessesWhere: state !== 'Retired',
    retireBusinessAreaNoActiveProcessesWhere: state !== 'Retired',
    spaceTypeNeedsSitesWhere: state === 'Active',
});
const requirement = (
    title: string,
    where: Partial<Record<'areas' | 'sites' | 'spaces' | 'spaceTypes' | 'systems' | 'systemTypes', string[]>>,
    addressed = true,
    state: RequirementsRow['state'] = 'InForce',
    source: RequirementsRow['source'] = 'Law',
    reference: string | null = null,
): RequirementsRow => ({
    id: title,
    title,
    party: 'p',
    source,
    reference,
    addressed,
    regime: null,
    owner: 'o',
    areas: (where.areas ?? []).map(uuid),
    sites: (where.sites ?? []).map(uuid),
    spaces: (where.spaces ?? []).map(uuid),
    spaceTypes: (where.spaceTypes ?? []).map(uuid),
    systems: (where.systems ?? []).map(uuid),
    systemTypes: (where.systemTypes ?? []).map(uuid),
    clauses: [],
    clausesCoveredByWhere: true,
    applications: [],
    hosts: [],
    dataStores: [],
    equipment: [],
    accounts: [],
    state,
    interestedPartiesRequirementsWhere: state === 'InForce',
    retireInterestedPartyNoActiveRequirementsWhere: state === 'InForce',
    partyWithoutRequirementsFindingRequirementsCountWhere: state === 'InForce',
    partyName: 'Party',
});
const scope = (over: Partial<ScopeDetails> = {}): ScopeDetails => ({
    id: uuid('ISMS'),
    owner: asId<'Team'>(uuid('team')),
    name: 'ISMS',
    statement: null,
    areas: [ofArea('Transport'), ofArea('IT')],
    sites: [ofSite('HAM')],
    excludedAreas: [{ area: ofArea('Garage'), reason: 'Contracted out' }],
    excludedSites: [{ site: ofSite('HAM-W'), reason: 'Garage only' }],
    interfaces: [],
    state: 'Active',
    ...over,
});
const areas = [area('Transport'), area('IT'), area('Garage'), area('Facility'), area('Old', 'Retired')];
const sites = [site('HAM'), site('HAM-W'), site('FRA'), site('OLD', 'Closed')];

describe('scope statement', () => {
    it('puts the areas in scope by name with their active processes, and what is out with its reason', () => {
        const s = statement(
            scope(),
            areas,
            [process('Line haul', 'Transport'), process('Gone', 'Transport', 'Retired')],
            sites,
            [],
        );
        expect(s.areasIn.map((a) => [a.name, a.processes])).toEqual([
            ['IT', []],
            ['Transport', ['Line haul']],
        ]);
        expect(s.areasOut.map((a) => [a.name, a.reason])).toEqual([['Garage', 'Contracted out']]);
        expect(s.sitesOut.map((x) => x.name)).toEqual(['HAM-W']);
    });

    it('lists active areas and open sites that are neither in nor out as undecided', () => {
        const s = statement(scope(), areas, [], sites, []);
        expect(s.undecided.map((x) => x.name)).toEqual(['Facility', 'FRA']);
    });

    it('takes in the addressed requirements in force that apply to an area or site in scope, standards first', () => {
        const rs = [
            requirement('GDPR', { areas: ['IT'] }),
            requirement('At HAM', { sites: ['HAM'] }, true, 'InForce', 'Contract'),
            requirement('ADR', { areas: ['Transport'] }, false),
            requirement('Garage only', { areas: ['Garage'] }),
            requirement('Withdrawn', { areas: ['IT'] }, true, 'Withdrawn'),
            requirement('Run an ISMS', { areas: ['Transport'] }, true, 'InForce', 'Standard', 'ISO/IEC 27001:2022'),
            requirement('Run a QMS', { areas: ['IT'] }, true, 'InForce', 'Standard'),
        ];
        const s = statement(scope(), areas, [], sites, rs);
        expect(s.requirements.map((r) => r.title)).toEqual(['Run a QMS', 'Run an ISMS', 'GDPR', 'At HAM']);
    });

    it('takes in a requirement that reaches the scope through a space at its sites or a system its processes need (D-22)', () => {
        const space = (name: string, at: string, type: string, state: SpacesRow['state'] = 'Active'): SpacesRow => ({
            id: uuid(name),
            name,
            site: uuid(at),
            parent: null,
            type: uuid(type),
            owner: 'o',
            state,
            sitesSpacesWhere: true,
            spaceTypesSpacesWhere: true,
            retireSpaceNoActiveSubSpacesWhere: true,
            mobility: 'Fixed',
            units: null,
            spacesProtectionWithin: state === 'Active',
        });
        const system = (
            name: string,
            type: string,
            state: TechnicalSystemsRow['state'] = 'InUse',
        ): TechnicalSystemsRow => ({
            id: uuid(name),
            name,
            parent: null,
            type: uuid(type),
            owner: 'o',
            isoRelevant: true,
            state,
            systemTypesSystemsWhere: true,
            technicalSystemsConfidentialityWithin: state === 'InUse',
            technicalSystemsIntegrityWithin: state === 'InUse',
            technicalSystemsAvailabilityWithin: state === 'InUse',
        });
        const need = (of: string, by: string, state: SystemNeedsRow['state'] = 'Active'): SystemNeedsRow => ({
            id: `${by}/${of}`,
            process: by,
            technicalSystem: uuid(of),
            importance: 'Needed',
            confidentiality: 'Normal',
            integrity: 'Normal',
            availability: 'Normal',
            state,
            technicalSystemsNeedsWhere: true,
            technicalSystemsConfidentialityWhere: true,
            technicalSystemsIntegrityWhere: true,
            technicalSystemsAvailabilityWhere: true,
            retireTechnicalSystemNotNeededWhere: true,
            systemHostsConfidentialityWhere: true,
            systemHostsIntegrityWhere: true,
            systemHostsAvailabilityWhere: true,
        });
        const assets = {
            spaces: [
                space('Server room', 'HAM', 'Server rooms'),
                space('Old cage', 'HAM', 'Cages', 'Retired'),
                space('FRA yard', 'FRA', 'Yards'),
            ],
            systems: [system('TMS', 'IT systems'), system('Fridge', 'Cooling'), system('Old', 'Legacy', 'Retired')],
            systemNeeds: [need('TMS', 'Line haul'), need('Fridge', 'Repairs'), need('Old', 'Line haul')],
        };
        const ps = [process('Line haul', 'Transport'), process('Repairs', 'Garage')];
        const rs = [
            requirement('In the server room', { spaces: ['Server room'] }),
            requirement('Of every server room', { spaceTypes: ['Server rooms'] }),
            requirement('Of the TMS', { systems: ['TMS'] }),
            requirement('Of every IT system', { systemTypes: ['IT systems'] }),
            requirement('Of retired cages', { spaceTypes: ['Cages'] }),
            requirement('At the FRA yard', { spaces: ['FRA yard'] }),
            requirement('Of the fridge, for repairs out of scope', { systems: ['Fridge'] }),
            requirement('Of retired systems', { systemTypes: ['Legacy'] }),
        ];
        expect(statement(scope(), areas, ps, sites, rs).requirements).toEqual([]);
        const s = statement(scope(), areas, ps, sites, rs, [], assets);
        expect(s.requirements.map((r) => r.title)).toEqual([
            'In the server room',
            'Of every IT system',
            'Of every server room',
            'Of the TMS',
        ]);
    });

    it('names the regimes the active processes of its areas fall under, each with those processes (D-17)', () => {
        const regime = (name: string, kind: RegimesRow['kind']): RegimesRow => ({
            id: uuid(name),
            name,
            actionRpn: null,
            actionSeverity: null,
            acceptableRpn: null,
            kind,
            reference: null,
            owner: 'o',
            state: 'Active',
        });
        const ps = [
            process('Line haul', 'Transport', 'Active', ['TAPA TSR', 'ISO 9001']),
            process('Dispatch', 'Transport', 'Active', ['ISO 9001']),
            process('Old tours', 'Transport', 'Retired', ['GDP']),
            process('Repairs', 'Garage', 'Active', ['GDP']),
        ];
        const s = statement(
            scope(),
            areas,
            ps,
            sites,
            [],
            [regime('ISO 9001', 'Standard'), regime('TAPA TSR', 'Scheme')],
        );
        expect(s.regimes.map((r) => [r.name, r.kind, r.processes])).toEqual([
            ['ISO 9001', 'Standard', ['Dispatch', 'Line haul']],
            ['TAPA TSR', 'Scheme', ['Line haul']],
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
