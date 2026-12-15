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
    partyWithoutRequirementsFindingRequirementsCountWhere: state === 'InForce',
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
});
