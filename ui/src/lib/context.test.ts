import { describe, expect, it } from 'vitest';
import type { InterestedPartiesRow, RequirementsRow } from './api';
import { partyContext } from './context';

const party = (
    name: string,
    requirements: number,
    state: InterestedPartiesRow['state'] = 'Active',
): InterestedPartiesRow => ({
    id: name,
    name,
    kind: 'Customer',
    owner: 'c',
    state,
    requirements,
});
type Where = Partial<Pick<RequirementsRow, 'areas' | 'sites' | 'spaces' | 'spaceTypes' | 'systems' | 'systemTypes'>>;
const requirement = (
    title: string,
    source: RequirementsRow['source'],
    addressed: boolean,
    where: Where = { areas: ['Transport'] },
    state: RequirementsRow['state'] = 'InForce',
): RequirementsRow => ({
    id: title,
    title,
    party: 'p',
    source,
    reference: null,
    addressed,
    regime: null,
    owner: 'c',
    areas: where.areas ?? [],
    sites: where.sites ?? [],
    spaces: where.spaces ?? [],
    spaceTypes: where.spaceTypes ?? [],
    systems: where.systems ?? [],
    systemTypes: where.systemTypes ?? [],
    state,
    interestedPartiesRequirementsWhere: state === 'InForce',
    retireInterestedPartyNoActiveRequirementsWhere: state === 'InForce',
});

describe('party context', () => {
    it('counts active parties, requirements the management system addresses, and requirements in force by source', () => {
        const c = partyContext(
            [party('Pharma', 2), party('Old', 0, 'Retired')],
            [
                requirement('GDPR', 'Law', true),
                requirement('ADR', 'Law', false),
                requirement('GDP', 'Contract', true),
                requirement('Gone', 'Contract', true, {}, 'Withdrawn'),
            ],
        );
        expect(c.parties).toBe(1);
        expect(c.addressed).toBe(2);
        expect(c.bySource).toEqual([
            { source: 'Law', count: 2 },
            { source: 'Contract', count: 1 },
        ]);
    });

    it('lists active parties without a requirement in force, by name', () => {
        const c = partyContext(
            [party('Pharma', 2), party('Neighbours', 0), party('Insurer', 0), party('Old', 0, 'Retired')],
            [],
        );
        expect(c.partiesWithoutRequirements.map((p) => p.name)).toEqual(['Insurer', 'Neighbours']);
    });

    it('lists addressed requirements in force that name no area, site, space, technical system or type of either', () => {
        const c = partyContext(
            [],
            [
                requirement('NIS2', 'Law', true, {}),
                requirement('Arbeitsschutz', 'Law', false, {}),
                requirement('At a site', 'Contract', true, { sites: ['HAM'] }),
                requirement('In an area', 'Contract', true, { areas: ['IT'] }),
                requirement('In a space', 'Law', true, { spaces: ['Server room'] }),
                requirement('Of a space type', 'Law', true, { spaceTypes: ['Cold room'] }),
                requirement('Of a system', 'Law', true, { systems: ['ERP'] }),
                requirement('Of a system type', 'Law', true, { systemTypes: ['Refrigeration'] }),
                requirement('Withdrawn', 'Law', true, {}, 'Withdrawn'),
            ],
        );
        expect(c.requirementsWithoutPlace.map((r) => r.title)).toEqual(['NIS2']);
    });
});
