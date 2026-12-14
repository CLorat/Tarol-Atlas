import { describe, expect, it } from 'vitest';
import type {
    BusinessProcessesRow,
    NeedsRow,
    ProtectionLevel,
    ProtectionNeed,
    SpaceTypeNeedsRow,
    SpacesRow,
    SystemNeedsRow,
    TechnicalSystemsRow,
} from './api';
import { protectionNeeds, type ProtectionInput } from './protection';

const space = (
    name: string,
    parent: string | null = null,
    state: SpacesRow['state'] = 'Active',
    type = 'Hall',
    site = 'HAM-2',
): SpacesRow => ({
    id: name,
    name,
    site,
    parent,
    type,
    owner: 'Facility',
    state,
    sitesSpacesWhere: true,
    spaceTypesSpacesWhere: true,
    retireSpaceNoActiveSubSpacesWhere: true,
    siteName: site,
});
const need = (
    process: string,
    target: string,
    protection: ProtectionLevel,
    state: NeedsRow['state'] = 'Active',
): NeedsRow => ({
    id: `${process}/${target}`,
    process,
    space: target,
    importance: 'Needed',
    protection,
    state,
    spacesNeedsWhere: state === 'Active',
    processName: process,
    spaceName: target,
});
const process = (
    name: string,
    sites: string[],
    state: BusinessProcessesRow['state'] = 'Active',
): BusinessProcessesRow => ({
    id: name,
    name,
    kind: 'ValueCreating',
    domains: [],
    area: 'a',
    owner: 'o',
    sites,
    regimes: [],
    state,
    businessDomainsProcessesWhere: true,
    businessAreasProcessesWhere: true,
    regimesProcessesWhere: true,
    retireBusinessAreaNoActiveProcessesWhere: true,
});
const typeNeed = (
    process: string,
    spaceType: string,
    protection: ProtectionLevel,
    state: SpaceTypeNeedsRow['state'] = 'Active',
): SpaceTypeNeedsRow => ({
    id: `${process}/${spaceType}`,
    process,
    spaceType,
    importance: 'Needed',
    protection,
    state,
    processName: process,
    spaceTypeName: spaceType,
});
const system = (name: string): TechnicalSystemsRow => ({
    id: name,
    name,
    type: 'IT system',
    vendor: null,
    owner: 'IT',
    state: 'InUse',
    systemTypesSystemsWhere: true,
    typeName: 'IT system',
});
type Cia = [ProtectionNeed, ProtectionNeed, ProtectionNeed];
const systemNeed = (process: string, target: string, [c, i, a]: Cia): SystemNeedsRow => ({
    id: `${process}/${target}`,
    process,
    technicalSystem: target,
    importance: 'Needed',
    confidentiality: c,
    integrity: i,
    availability: a,
    state: 'Active',
    technicalSystemsNeedsWhere: true,
    retireTechnicalSystemNotNeededWhere: true,
    processName: process,
    technicalSystemName: target,
});
const input = (over: Partial<ProtectionInput>): ProtectionInput => ({
    spaces: [],
    spaceNeeds: [],
    spaceTypeNeeds: [],
    processes: [],
    systems: [],
    systemNeeds: [],
    ...over,
});

describe('protection needs', () => {
    it('gives each space the highest level its active needs require', () => {
        const { spaces } = protectionNeeds(
            input({
                spaces: [space('Cold store 1')],
                spaceNeeds: [
                    need('Inventory', 'Cold store 1', 'Internal'),
                    need('Storage', 'Cold store 1', 'Restricted'),
                    need('Gone', 'Cold store 1', 'HighSecurity', 'Dropped'),
                ],
            }),
        );
        expect(spaces[0]).toMatchObject({
            protection: 'Restricted',
            neededBy: [{ process: 'Inventory' }, { process: 'Storage' }],
        });
    });

    it('gives a space the highest of the active spaces inside it, and lists the space nothing needs', () => {
        const { spaces, unneeded } = protectionNeeds(
            input({
                spaces: [
                    space('Hall B'),
                    space('High-value cage', 'Hall B'),
                    space('Old cage', 'Hall B', 'Retired'),
                    space('Yard'),
                ],
                spaceNeeds: [
                    need('Storage', 'High-value cage', 'HighSecurity'),
                    need('Gone', 'Old cage', 'HighSecurity'),
                ],
            }),
        );
        const hall = spaces.find((s) => s.name === 'Hall B');
        expect(hall).toMatchObject({ protection: 'HighSecurity', through: ['High-value cage'], neededBy: [] });
        expect(spaces.map((s) => s.name)).toEqual(['Hall B', 'High-value cage', 'Yard']);
        expect(unneeded).toEqual([{ kind: 'space', id: 'Yard', name: 'Yard' }]);
    });

    it('raises every active space of a needed kind at the active process’s sites, naming the need (D-23)', () => {
        const { spaces } = protectionNeeds(
            input({
                spaces: [
                    space('Cold store 1', null, 'Active', 'Cold room', 'HAM-2'),
                    space('Cold store 2', null, 'Active', 'Cold room', 'HAM-2'),
                    space('Bremen cold room', null, 'Active', 'Cold room', 'BRE'),
                    space('Hall A', null, 'Active', 'Hall', 'HAM-2'),
                ],
                spaceNeeds: [need('Inventory', 'Cold store 2', 'HighSecurity')],
                processes: [process('Storage', ['HAM-2']), process('Old storage', ['BRE'], 'Retired')],
                spaceTypeNeeds: [
                    typeNeed('Storage', 'Cold room', 'Restricted'),
                    typeNeed('Old storage', 'Cold room', 'HighSecurity'),
                ],
            }),
        );
        const of = (name: string) => spaces.find((s) => s.name === name);
        expect(of('Cold store 1')).toMatchObject({
            protection: 'Restricted',
            neededBy: [{ process: 'Storage', spaceType: 'Cold room' }],
        });
        expect(of('Cold store 2')?.protection).toBe('HighSecurity');
        expect(of('Bremen cold room')?.protection).toBeUndefined();
        expect(of('Hall A')?.protection).toBeUndefined();
    });

    it('gives a technical system the highest of each of C, I and A its needs require', () => {
        const { systems, unneeded } = protectionNeeds(
            input({
                systems: [system('TMS'), system('ERP')],
                systemNeeds: [
                    systemNeed('Line haul', 'TMS', ['Normal', 'High', 'VeryHigh']),
                    systemNeed('Dispatch', 'TMS', ['High', 'High', 'High']),
                ],
            }),
        );
        expect(systems[0]).toMatchObject({
            name: 'TMS',
            confidentiality: 'High',
            integrity: 'High',
            availability: 'VeryHigh',
        });
        expect(unneeded).toEqual([{ kind: 'system', id: 'ERP', name: 'ERP' }]);
    });
});
