import { describe, expect, it } from 'vitest';
import type {
    ApplicationsRow,
    BusinessProcessesRow,
    ContractState,
    DataStoresRow,
    DevicesRow,
    HostProtectionRow,
    ClusterMembersRow,
    EquipmentListRow,
    EquipmentProtectionRow,
    HostDependenciesRow,
    HostsRow,
    NeedsRow,
    ProtectionLevel,
    ProtectionNeed,
    SpaceTypeNeedsRow,
    SpaceTypeProtectionRow,
    SpacesRow,
    SystemNeedsRow,
    TechnicalSystemsRow,
    VendorProtectionRow,
    VendorsRow,
} from './api';
import { protectionNeeds, type Coverage, type ProtectionInput } from './protection';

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
    mobility: 'Fixed',
    units: null,
    spacesProtectionWithin: state === 'Active',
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
    spaceTypeProtectionOwnProtectionWhere: state === 'Active',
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
    deliversTo: [],
    state,
    businessDomainsProcessesWhere: true,
    businessAreasProcessesWhere: true,
    regimesProcessesWhere: true,
    retireBusinessAreaNoActiveProcessesWhere: true,
    spaceTypeNeedsSitesWhere: state === 'Active',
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
    spaceTypeProtectionProtectionWhere: state === 'Active',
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
    owner: 'IT',
    isoRelevant: true,
    state,
    systemTypesSystemsWhere: true,
    technicalSystemsConfidentialityWithin: state === 'InUse',
    technicalSystemsIntegrityWithin: state === 'InUse',
    technicalSystemsAvailabilityWithin: state === 'InUse',
    typeName: 'IT system',
});
type Cia = [ProtectionNeed, ProtectionNeed, ProtectionNeed];
// what the lists' max rollups keep (D-29, D-34): the highest the active needs on it and on the items below it require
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
    systemHostsConfidentialityWhere: true,
    systemHostsIntegrityWhere: true,
    systemHostsAvailabilityWhere: true,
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
    spaceTypeProtection: [],
    hostProtection: [],
    vendors: [],
    coverage: [],
    vendorProtection: [],
    devices: [],
    ...over,
});
// D-43: a vendor, a contract with it in force covering items, and what the server keeps of what they cover
const vendor = (name: string, state: VendorsRow['state'] = 'Active'): VendorsRow => ({
    id: name,
    name,
    kind: 'k',
    owner: 'IT',
    areas: [],
    personalData: false,
    state,
    vendorKindsVendorsWhere: true,
    kindName: 'Software vendor',
});
const contract = (
    vendorId: string,
    cover: Omit<Coverage, 'vendor' | 'state'>,
    state: ContractState = 'Active',
): Coverage => ({
    vendor: vendorId,
    state,
    ...cover,
});
const vendorEarning = (name: string, values: Partial<VendorProtectionRow>): VendorProtectionRow => ({
    id: name,
    name,
    state: 'Active',
    ...values,
});
const device = (name: string, system: string): DevicesRow =>
    ({ id: name, name, system, kind: 'Sensor', state: 'InUse' }) as DevicesRow;
// what the server's lists keep (D-41): a space's level through its type, a host's C/I/A through what runs on it
const throughType = (row: SpacesRow, protection: ProtectionLevel): SpaceTypeProtectionRow =>
    ({
        id: row.id,
        name: row.name,
        type: row.type,
        site: row.site,
        parent: row.parent,
        state: row.state,
        protection,
    }) as SpaceTypeProtectionRow;
const earning = (name: string, application: Partial<Cia> = [], store: Partial<Cia> = []): HostProtectionRow =>
    ({
        id: name,
        name,
        applicationConfidentiality: application[0] ?? null,
        applicationIntegrity: application[1] ?? null,
        applicationAvailability: application[2] ?? null,
        storeConfidentiality: store[0] ?? null,
        storeIntegrity: store[1] ?? null,
        storeAvailability: store[2] ?? null,
    }) as HostProtectionRow;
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
    owner: 'IT',
    state,
    operatingSystemsHostsWhere: false,
    type: null,
});
const application = (
    name: string,
    system: string,
    hosts: string[],
    state: ApplicationsRow['state'] = 'InUse',
): ApplicationsRow => ({
    id: name,
    name,
    system,
    maker: null,
    release: null,
    hosts,
    owner: 'IT',
    state,
    systemHostsApplicationHostsWhere: state === 'InUse',
    frameworks: [],
    characteristics: [],
    frameworksApplicationsWhere: state === 'InUse',
    makersApplicationsWhere: true,
});
const dataStore = (name: string, system: string, hosts: string[]): DataStoresRow => ({
    id: name,
    name,
    engine: null,
    frameworksDataStoresWhere: true,
    system,
    kind: 'Database',
    technology: null,
    hosts,
    owner: 'IT',
    state: 'InUse',
    systemHostsStoreHostsWhere: true,
    type: null,
    characteristics: [],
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

    it('names the active spaces inside a space that earn a level, and lists the space nothing needs (D-34)', () => {
        const { spaces, unneeded } = protectionNeeds(
            input({
                spaces: [
                    // the list's level covers the active spaces inside (within parent)
                    needing(space('Hall B'), 'HighSecurity'),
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

    it('takes the level of the spaces inside from the list, not from their rows again (D-34)', () => {
        const { spaces } = protectionNeeds(
            input({
                spaces: [space('Hall B'), needing(space('High-value cage', 'Hall B'), 'HighSecurity')],
                spaceNeeds: [need('Storage', 'High-value cage', 'HighSecurity')],
            }),
        );
        // the server didn't raise Hall B, so the page doesn't either
        expect(spaces.find((s) => s.name === 'Hall B')?.protection).toBeUndefined();
    });

    it('takes what a space earns through its type from the server, not from the needs again (D-23, D-41)', () => {
        const hall = space('Hall B', null, 'Active', 'Hall', 'HAM-2');
        const cooling = space('Cooling area', 'Hall B', 'Active', 'Hall', 'HAM-2');
        const store = space('Cold store 1', 'Cooling area', 'Active', 'Cold room', 'HAM-2');
        const { spaces } = protectionNeeds(
            input({
                spaces: [hall, cooling, store, space('Old cold store', 'Hall B', 'Retired', 'Cold room', 'HAM-2')],
                processes: [process('Storage', ['HAM-2'])],
                spaceTypeNeeds: [typeNeed('Storage', 'Cold room', 'Restricted')],
                // the server's level reaches Hall B and the cooling area through the store inside them; Hall B's is higher
                spaceTypeProtection: [
                    throughType(hall, 'HighSecurity'),
                    throughType(cooling, 'Restricted'),
                    throughType(store, 'Restricted'),
                ],
            }),
        );
        expect(spaces.find((s) => s.name === 'Hall B')).toMatchObject({
            protection: 'HighSecurity',
            through: ['Cooling area'],
        });
        expect(spaces.find((s) => s.name === 'Cooling area')).toMatchObject({
            protection: 'Restricted',
            through: ['Cold store 1'],
        });
    });

    it('names the needs of a space’s kind by the active process at its site; the level is the server’s (D-23, D-41)', () => {
        const store1 = space('Cold store 1', null, 'Active', 'Cold room', 'HAM-2');
        const { spaces } = protectionNeeds(
            input({
                spaces: [
                    store1,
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
                spaceTypeProtection: [throughType(store1, 'Restricted')],
            }),
        );
        const of = (name: string) => spaces.find((s) => s.name === name);
        expect(of('Cold store 1')).toMatchObject({
            protection: 'Restricted',
            neededBy: [{ process: 'Storage', spaceType: 'Cold room' }],
        });
        expect(of('Cold store 2')?.protection).toBe('HighSecurity');
        // without the server's row the type's need gives no level: the page computes none itself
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

    it('leaves a system not relevant to ISO 27001 off the page, needed or not (D-42)', () => {
        const refrigeration = { ...system('Cold store refrigeration'), isoRelevant: false };
        const { systems, unneeded } = protectionNeeds(
            input({
                systems: [
                    requiring(system('WMS'), ['High', 'VeryHigh', 'VeryHigh']),
                    refrigeration,
                    {
                        ...system('Compressor set 1', 'Cold store refrigeration'),
                        isoRelevant: false,
                    },
                ],
                systemNeeds: [
                    systemNeed('Storage', 'WMS', ['High', 'VeryHigh', 'VeryHigh']),
                    {
                        ...systemNeed('Storage', 'Cold store refrigeration', ['Normal', 'Normal', 'Normal']),
                        confidentiality: null,
                        integrity: null,
                        availability: null,
                    },
                ],
            }),
        );
        expect(systems.map((a) => a.name)).toEqual(['WMS']);
        expect(unneeded).toEqual([]);
    });

    it('names the parts in use a whole earns through; the list covers them (D-26, D-34)', () => {
        const { systems, unneeded } = protectionNeeds(
            input({
                systems: [
                    // the list's C, I and A cover its parts in use, to any depth (within parent)
                    requiring(system('Refrigeration'), ['High', 'High', 'VeryHigh']),
                    requiring(system('Compressor set 1', 'Refrigeration'), ['High', 'High', 'VeryHigh']),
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

    it('takes a whole’s C, I and A from the list, not from its parts again (D-34)', () => {
        const { systems } = protectionNeeds(
            input({
                systems: [
                    requiring(system('Refrigeration'), ['Normal', 'Normal', 'Normal']),
                    requiring(system('Compressor set 1', 'Refrigeration'), ['VeryHigh', 'VeryHigh', 'VeryHigh']),
                ],
            }),
        );
        expect(systems.find((a) => a.name === 'Refrigeration')).toMatchObject({
            confidentiality: 'Normal',
            integrity: 'Normal',
            availability: 'Normal',
            through: ['Compressor set 1'],
        });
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
                hostProtection: [
                    earning('esx-01', ['High', 'High', 'VeryHigh'], ['Normal', 'VeryHigh', 'High']),
                    earning('tms-app-01', ['High', 'High', 'VeryHigh']),
                    earning('wms-db-01', [], ['Normal', 'VeryHigh', 'High']),
                    earning('portal-01'),
                    earning('idle-01'),
                ],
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
                hostProtection: [earning('loop-01', ['High', 'High', 'High'])],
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

    it('takes what a host earns from the server, also from what the page’s lists do not show (D-41)', () => {
        const { hosts } = protectionNeeds(
            input({
                hosts: [host('esx-01')],
                hostProtection: [earning('esx-01', ['Normal', 'High', 'Normal'], ['VeryHigh', 'Normal', 'Normal'])],
            }),
        );
        expect(hosts[0]).toMatchObject({
            confidentiality: 'VeryHigh',
            integrity: 'High',
            availability: 'Normal',
            runs: [],
        });
    });

    // D-70: a member of a virtualization cluster earns its cluster's, since any member may run any machine on it
    const member = (
        name: string,
        memberOf: string | null,
        application: Partial<Cia> = [],
        state: HostsRow['state'] = 'InUse',
    ) =>
        ({
            id: name,
            name,
            kind: 'Physical',
            memberOf,
            state,
            applicationConfidentiality: application[0] ?? null,
            applicationIntegrity: application[1] ?? null,
            applicationAvailability: application[2] ?? null,
            storeConfidentiality: null,
            storeIntegrity: null,
            storeAvailability: null,
        }) as ClusterMembersRow;

    it('gives a cluster member what its cluster earns, as the server keeps it, and names the cluster (D-70)', () => {
        const { hosts } = protectionNeeds(
            input({
                hosts: [host('vsan', null, 'InUse', 'Cluster'), host('esx-01'), host('esx-02'), host('vm-01', 'vsan')],
                hostProtection: [
                    earning('vsan', ['High', 'VeryHigh', 'Normal']),
                    earning('vm-01', ['High', 'VeryHigh', 'Normal']),
                ],
                clusterMembers: [member('esx-01', 'vsan', ['High', 'VeryHigh', 'Normal']), member('esx-02', null)],
            }),
        );
        expect(hosts.find((h) => h.name === 'esx-01')).toMatchObject({
            confidentiality: 'High',
            integrity: 'VeryHigh',
            through: ['vsan'],
        });
        expect(hosts.find((h) => h.name === 'esx-02')).toMatchObject({ confidentiality: undefined, through: [] });
        expect(hosts.find((h) => h.name === 'vsan')).toMatchObject({ through: ['vm-01'] });
    });

    it('gives a cluster member what the whole earns of a part nothing needs on its cluster’s machines (D-26, D-70)', () => {
        const { hosts } = protectionNeeds(
            input({
                systems: [requiring(system('TMS'), ['High', 'Normal', 'VeryHigh']), system('Driver app', 'TMS')],
                systemNeeds: [systemNeed('Order to delivery', 'TMS', ['High', 'Normal', 'VeryHigh'])],
                hosts: [host('vsan', null, 'InUse', 'Cluster'), host('esx-01'), host('vm-01', 'vsan')],
                applications: [application('Driver app backend', 'Driver app', ['vm-01'])],
                clusterMembers: [member('esx-01', 'vsan')],
            }),
        );
        expect(hosts.find((h) => h.name === 'esx-01')).toMatchObject({ availability: 'VeryHigh', through: ['vsan'] });
    });

    it('gives a vendor what the cluster of a member it covers earns, as the server keeps it (D-70)', () => {
        const { vendors } = protectionNeeds(
            input({
                vendors: [vendor('Server Maker')],
                vendorProtection: [vendorEarning('Server Maker', { memberApplicationAvailability: 'VeryHigh' })],
            }),
        );
        expect(vendors[0]).toMatchObject({ availability: 'VeryHigh' });
    });

    // D-74: equipment earns what the hosts that depend on it earn, and what the equipment that depends on it earns
    const piece = (name: string, kind: EquipmentListRow['kind'], dependsOn: string[] = []) =>
        ({ id: name, name, kind, dependsOn, state: 'InUse' }) as unknown as EquipmentListRow;
    const dependsOnRow = (name: string, dependsOn: string[]) =>
        ({ id: name, name, kind: 'Physical', dependsOn, state: 'InUse' }) as unknown as HostDependenciesRow;

    it('gives equipment what the hosts that depend on it earn, and down the chain to the UPS (D-74)', () => {
        const { equipment } = protectionNeeds(
            input({
                hosts: [host('esx-01')],
                hostProtection: [earning('esx-01', ['High', 'VeryHigh', 'Normal'])],
                equipment: [piece('ups', 'Ups'), piece('pdu-a', 'Pdu', ['ups']), piece('core-sw', 'Switch', ['pdu-a'])],
                hostDependencies: [dependsOnRow('esx-01', ['core-sw'])],
            }),
        );
        const byName = new Map(equipment.map((e) => [e.name, e]));
        expect(byName.get('core-sw')).toMatchObject({ integrity: 'VeryHigh', through: ['esx-01'] });
        expect(byName.get('pdu-a')).toMatchObject({ integrity: 'VeryHigh', through: ['core-sw'] });
        expect(byName.get('ups')).toMatchObject({ confidentiality: 'High', integrity: 'VeryHigh', through: ['pdu-a'] });
    });

    it('takes what equipment earns from the server and stops at a loop of dependencies (D-74)', () => {
        const { equipment } = protectionNeeds(
            input({
                equipment: [piece('a', 'Pdu', ['b']), piece('b', 'Ups', ['a'])],
                equipmentProtection: [
                    {
                        id: 'a',
                        name: 'a',
                        memberApplicationAvailability: 'VeryHigh',
                    } as unknown as EquipmentProtectionRow,
                ],
            }),
        );
        expect(equipment.find((e) => e.name === 'a')).toMatchObject({ availability: 'VeryHigh' });
        expect(equipment.find((e) => e.name === 'b')).toMatchObject({ availability: 'VeryHigh', through: ['a'] });
    });

    it('takes what a vendor earns from the server, also from what the page’s lists do not show (D-43)', () => {
        const { vendors } = protectionNeeds(
            input({
                vendors: [vendor('TMS Soft'), vendor('Gone', 'Ended')],
                vendorProtection: [
                    vendorEarning('TMS Soft', {
                        systemConfidentiality: 'Normal',
                        hostApplicationAvailability: 'VeryHigh',
                        spaceProtection: 'Internal',
                        spaceTypeProtection: 'Restricted',
                    }),
                ],
            }),
        );
        expect(vendors).toEqual([
            {
                id: 'TMS Soft',
                name: 'TMS Soft',
                kind: 'Software vendor',
                confidentiality: 'Normal',
                integrity: undefined,
                availability: 'VeryHigh',
                protection: 'Restricted',
                through: [],
            },
        ]);
    });

    it('gives a vendor what the systems of the components its contracts cover earn, and names them (D-43)', () => {
        const tms = requiring(system('TMS'), ['High', 'VeryHigh', 'Normal']);
        const { vendors } = protectionNeeds(
            input({
                systems: [tms, system('Driver app', 'TMS')],
                vendors: [vendor('TMS Soft'), vendor('Sensors Inc')],
                applications: [application('TMS core', 'TMS', [])],
                devices: [device('Scanner 1', 'Driver app')],
                coverage: [
                    contract('TMS Soft', { systems: ['TMS'], applications: ['TMS core'] }),
                    // a part nothing needs earns its whole's (D-26)
                    contract('Sensors Inc', { devices: ['Scanner 1'] }),
                    contract('Sensors Inc', { systems: ['TMS'] }, 'Ended'),
                ],
            }),
        );
        expect(vendors.map((v) => [v.name, v.confidentiality, v.integrity, v.availability, v.through])).toEqual([
            ['Sensors Inc', 'High', 'VeryHigh', 'Normal', ['Scanner 1']],
            ['TMS Soft', 'High', 'VeryHigh', 'Normal', ['TMS', 'TMS core']],
        ]);
    });
});
