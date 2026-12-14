import { describe, expect, it } from 'vitest';
import type { ApplicationNeedsRow, ApplicationsRow, NeedsRow, ProtectionLevel, ProtectionNeed, SpacesRow } from './api';
import { protectionNeeds } from './protection';

const space = (name: string, parent: string | null = null, state: SpacesRow['state'] = 'Active'): SpacesRow => ({
    id: name,
    name,
    site: 'HAM-2',
    parent,
    type: 'Hall',
    owner: 'Facility',
    state,
    sitesSpacesWhere: true,
    spaceTypesSpacesWhere: true,
    retireSpaceNoActiveSubSpacesWhere: true,
    siteName: 'HAM-2',
});
type Rating = [ProtectionLevel, ProtectionNeed, ProtectionNeed, ProtectionNeed];
const need = (
    process: string,
    target: string,
    [p, c, i, a]: Rating,
    state: NeedsRow['state'] = 'Active',
): NeedsRow => ({
    id: `${process}/${target}`,
    process,
    space: target,
    importance: 'Needed',
    state,
    spacesNeedsWhere: state === 'Active',
    processName: process,
    spaceName: target,
    processProtection: p,
    processConfidentiality: c,
    processIntegrity: i,
    processAvailability: a,
});
const application = (name: string): ApplicationsRow => ({
    id: name,
    name,
    hosting: 'Saas',
    vendor: null,
    owner: 'IT',
    state: 'InUse',
});
const applicationNeed = (process: string, target: string, [p, c, i, a]: Rating): ApplicationNeedsRow => ({
    id: `${process}/${target}`,
    process,
    application: target,
    importance: 'Needed',
    state: 'Active',
    applicationsNeedsWhere: true,
    retireApplicationNotNeededWhere: true,
    processName: process,
    applicationName: target,
    processProtection: p,
    processConfidentiality: c,
    processIntegrity: i,
    processAvailability: a,
});

describe('protection needs', () => {
    it('gives each space the highest of the processes that need it, each need on its own', () => {
        const { spaces } = protectionNeeds(
            [space('Cold store 1')],
            [
                need('Storage', 'Cold store 1', ['Restricted', 'High', 'VeryHigh', 'High']),
                need('Inventory', 'Cold store 1', ['Internal', 'Normal', 'High', 'VeryHigh']),
                need('Gone', 'Cold store 1', ['HighSecurity', 'VeryHigh', 'VeryHigh', 'VeryHigh'], 'Dropped'),
            ],
            [],
            [],
        );
        expect(spaces[0]).toMatchObject({
            protection: 'Restricted',
            confidentiality: 'High',
            integrity: 'VeryHigh',
            availability: 'VeryHigh',
            neededBy: ['Storage', 'Inventory'],
        });
    });

    it('gives a space the highest of the active spaces inside it, and lists the space nothing needs', () => {
        const { spaces, unneeded } = protectionNeeds(
            [
                space('Hall B'),
                space('High-value cage', 'Hall B'),
                space('Old cage', 'Hall B', 'Retired'),
                space('Yard'),
            ],
            [
                need('Storage', 'High-value cage', ['HighSecurity', 'High', 'High', 'Normal']),
                need('Gone', 'Old cage', ['Public', 'VeryHigh', 'Normal', 'Normal']),
            ],
            [],
            [],
        );
        const hall = spaces.find((s) => s.name === 'Hall B');
        expect(hall).toMatchObject({
            protection: 'HighSecurity',
            confidentiality: 'High',
            through: ['High-value cage'],
        });
        expect(hall?.neededBy).toEqual([]);
        expect(spaces.map((s) => s.name)).toEqual(['Hall B', 'High-value cage', 'Yard']);
        expect(unneeded).toEqual([{ kind: 'space', id: 'Yard', name: 'Yard' }]);
    });

    it('gives an application the highest of the processes that need it', () => {
        const { applications, unneeded } = protectionNeeds(
            [],
            [],
            [application('TMS'), application('ERP')],
            [
                applicationNeed('Line haul', 'TMS', ['Internal', 'Normal', 'High', 'VeryHigh']),
                applicationNeed('Dispatch', 'TMS', ['Internal', 'High', 'High', 'High']),
            ],
        );
        expect(applications[0]).toMatchObject({
            name: 'TMS',
            protection: 'Internal',
            confidentiality: 'High',
            integrity: 'High',
            availability: 'VeryHigh',
        });
        expect(unneeded).toEqual([{ kind: 'application', id: 'ERP', name: 'ERP' }]);
    });
});
