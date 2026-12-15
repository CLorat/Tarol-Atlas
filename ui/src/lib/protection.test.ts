import { describe, expect, it } from 'vitest';
import type {
    ApplicationsRow,
    BusinessProcessesRow,
    DataStoresRow,
    HostsRow,
    NeedsRow,
    ProtectionLevel,
    ProtectionNeed,
    SpaceTypeNeedsRow,
    SpacesRow,
    SystemNeedsRow,
    TechnicalSystemsRow,
} from './api';
import { partsOfRetiredSystems, protectionNeeds, type ProtectionInput } from './protection';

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
    spacesProtectionWhere: state === 'Active',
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
const system = (
    name: string,
    parent: string | null = null,
    state: TechnicalSystemsRow['state'] = 'InUse',
): TechnicalSystemsRow => ({
    id: name,
    name,
    parent,
    type: 'IT system',
    vendor: null,
    owner: 'IT',
    state,
    systemTypesSystemsWhere: true,
    typeName: 'IT system',
});
type Cia = [ProtectionNeed, ProtectionNeed, ProtectionNeed];
// what the lists' max rollups keep (D-29): the highest its own active needs require
const needing = (row: SpacesRow, protection: ProtectionLevel): SpacesRow => ({ ...row, protection });
const requiring = (row: TechnicalSystemsRow, [c, i, a]: Cia): TechnicalSystemsRow => ({
    ...row,
    confidentiality: c,
    integrity: i,
    availability: a,
});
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
    technicalSystemsConfidentialityWhere: true,
    technicalSystemsIntegrityWhere: true,
    technicalSystemsAvailabilityWhere: true,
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
    hosts: [],
    applications: [],
    dataStores: [],
    ...over,
});
const host = (
    name: string,
    runsOn: string | null = null,
    state: HostsRow['state'] = 'InUse',
    kind: HostsRow['kind'] = runsOn === null ? 'Physical' : 'Virtual',
): HostsRow => ({
    id: name,
    name,
    kind,
    operatingSystem: null,
    runsOn,
    space: null,
    provider: null,
    region: null,
    owner: 'IT',
    state,
    operatingSystemsHostsWhere: false,
});
const application = (
    name: string,
    system: string,
    hosts: string[],
    state: ApplicationsRow['state'] = 'InUse',
): ApplicationsRow => ({ id: name, name, system, vendor: null, release: null, hosts, owner: 'IT', state });
const dataStore = (name: string, system: string, hosts: string[]): DataStoresRow => ({
    id: name,
    name,
    system,
    kind: 'Database',
    technology: null,
    hosts,
    owner: 'IT',
    state: 'InUse',
});

describe('protection needs', () => {
    it('takes a space’s own level from the list and names its active needs (D-29)', () => {
        const { spaces } = protectionNeeds(
            input({
                spaces: [needing(space('Cold store 1'), 'Restricted'), space('Yard')],
                spaceNeeds: [
                    need('Inventory', 'Cold store 1', 'Internal'),
                    need('Storage', 'Cold store 1', 'Restricted'),
                    need('Gone', 'Cold store 1', 'HighSecurity', 'Dropped'),
                    // the list's max is the truth: a need's level is not maximised again here
                    need('Yard work', 'Yard', 'HighSecurity'),
                ],
            }),
        );
        expect(spaces[0]).toMatchObject({
            protection: 'Restricted',
            neededBy: [{ process: 'Inventory' }, { process: 'Storage' }],
        });
        expect(spaces.find((s) => s.name === 'Yard')).toMatchObject({
            protection: undefined,
            neededBy: [{ process: 'Yard work' }],
        });
    });

    it('gives a space the highest of the active spaces inside it, and lists the space nothing needs', () => {
        const { spaces, unneeded } = protectionNeeds(
            input({
                spaces: [
                    space('Hall B'),
                    needing(space('High-value cage', 'Hall B'), 'HighSecurity'),
                    needing(space('Old cage', 'Hall B', 'Retired'), 'HighSecurity'),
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
                    needing(space('Cold store 2', null, 'Active', 'Cold room', 'HAM-2'), 'HighSecurity'),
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

    it('takes a technical system’s C, I and A from the list (D-29)', () => {
        const { systems, unneeded } = protectionNeeds(
            input({
                systems: [requiring(system('TMS'), ['High', 'High', 'VeryHigh']), system('ERP')],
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

    it('gives a whole the highest of each its parts in use earn, to any depth (D-26)', () => {
        const { systems, unneeded } = protectionNeeds(
            input({
                systems: [
                    system('Refrigeration'),
                    requiring(system('Compressor set 1', 'Refrigeration'), ['High', 'Normal', 'Normal']),
                    requiring(system('Condenser 1', 'Compressor set 1'), ['Normal', 'High', 'VeryHigh']),
                    requiring(system('Old controller', 'Refrigeration', 'Retired'), [
                        'VeryHigh',
                        'VeryHigh',
                        'VeryHigh',
                    ]),
                    system('Spare valve', 'Refrigeration'),
                    system('Spare pump'),
                ],
                systemNeeds: [
                    systemNeed('Cold chain', 'Condenser 1', ['Normal', 'High', 'VeryHigh']),
                    systemNeed('Cold chain', 'Compressor set 1', ['High', 'Normal', 'Normal']),
                    systemNeed('Cold chain', 'Old controller', ['VeryHigh', 'VeryHigh', 'VeryHigh']),
                ],
            }),
        );
        expect(systems.find((a) => a.name === 'Refrigeration')).toMatchObject({
            confidentiality: 'High',
            integrity: 'High',
            availability: 'VeryHigh',
            neededBy: [],
            through: ['Compressor set 1'],
        });
        // a part nothing needs is covered by its whole; a system of its own is a to-do
        expect(systems.find((a) => a.name === 'Spare valve')).toMatchObject({ neededBy: [], partOf: 'Refrigeration' });
        expect(unneeded).toEqual([{ kind: 'system', id: 'Spare pump', name: 'Spare pump' }]);
    });
    it('gives a host the highest of each the systems of what runs on it earn, and the hosts on it (D-28)', () => {
        const { hosts } = protectionNeeds(
            input({
                systems: [
                    requiring(system('TMS'), ['High', 'High', 'VeryHigh']),
                    requiring(system('WMS'), ['Normal', 'VeryHigh', 'High']),
                    requiring(system('Old portal', null, 'Retired'), ['VeryHigh', 'VeryHigh', 'VeryHigh']),
                ],
                systemNeeds: [
                    systemNeed('Order to delivery', 'TMS', ['High', 'High', 'VeryHigh']),
                    systemNeed('Storage', 'WMS', ['Normal', 'VeryHigh', 'High']),
                    systemNeed('Gone', 'Old portal', ['VeryHigh', 'VeryHigh', 'VeryHigh']),
                ],
                hosts: [
                    host('esx-01'),
                    host('tms-app-01', 'esx-01'),
                    host('wms-db-01', 'esx-01'),
                    host('old-vm', 'esx-01', 'Retired'),
                    host('portal-01', 'esx-01'),
                    host('idle-01'),
                ],
                applications: [
                    application('TMS core', 'TMS', ['tms-app-01']),
                    application('Old TMS client', 'TMS', ['old-vm']),
                    application('Portal', 'Old portal', ['portal-01']),
                    application('Retired WMS app', 'WMS', ['portal-01'], 'Retired'),
                ],
                dataStores: [dataStore('WMS database', 'WMS', ['wms-db-01'])],
            }),
        );
        expect(hosts.find((h) => h.name === 'tms-app-01')).toMatchObject({
            confidentiality: 'High',
            integrity: 'High',
            availability: 'VeryHigh',
            runs: [{ name: 'TMS core', system: 'TMS' }],
            through: [],
        });
        // the physical host carries both virtual machines: the highest of each
        expect(hosts.find((h) => h.name === 'esx-01')).toMatchObject({
            confidentiality: 'High',
            integrity: 'VeryHigh',
            availability: 'VeryHigh',
            runs: [],
            through: ['tms-app-01', 'wms-db-01'],
        });
        // a retired system, a retired application and a retired host give nothing
        expect(hosts.find((h) => h.name === 'portal-01')).toMatchObject({ runs: [], through: [] });
        expect(hosts.find((h) => h.name === 'portal-01')?.confidentiality).toBeUndefined();
        expect(hosts.map((h) => h.name)).not.toContain('old-vm');
        expect(hosts.find((h) => h.name === 'idle-01')?.availability).toBeUndefined();
    });

    it('stops at a host that runs on itself (D-28)', () => {
        const { hosts } = protectionNeeds(
            input({
                systems: [requiring(system('TMS'), ['High', 'High', 'High'])],
                systemNeeds: [systemNeed('Order to delivery', 'TMS', ['High', 'High', 'High'])],
                hosts: [host('loop-01', 'loop-01')],
                applications: [application('TMS core', 'TMS', ['loop-01'])],
            }),
        );
        expect(hosts[0]).toMatchObject({ name: 'loop-01', availability: 'High', through: [] });
    });

    it('gives a host what the whole earns of a part nothing needs that runs on it (D-28)', () => {
        const { hosts } = protectionNeeds(
            input({
                systems: [requiring(system('TMS'), ['High', 'Normal', 'VeryHigh']), system('Driver app', 'TMS')],
                systemNeeds: [systemNeed('Order to delivery', 'TMS', ['High', 'Normal', 'VeryHigh'])],
                hosts: [host('driver-app-k8s', null, 'InUse', 'Container')],
                applications: [application('Driver app backend', 'Driver app', ['driver-app-k8s'])],
            }),
        );
        expect(hosts[0]).toMatchObject({
            confidentiality: 'High',
            availability: 'VeryHigh',
            runs: [{ name: 'Driver app backend', system: 'Driver app' }],
        });
    });
});

describe('parts of retired systems', () => {
    it('lists the parts in use whose whole is no longer used (D-26)', () => {
        expect(
            partsOfRetiredSystems([
                system('Old refrigeration', null, 'Retired'),
                system('Compressor set 1', 'Old refrigeration'),
                system('Old valve', 'Old refrigeration', 'Retired'),
                system('TMS'),
                system('Driver app', 'TMS'),
            ]),
        ).toEqual([{ id: 'Compressor set 1', name: 'Compressor set 1', whole: 'Old refrigeration' }]);
    });
});
