import { describe, expect, it } from 'vitest';
import type { ApplicationsRow, DataStoresRow, EquipmentListRow, HostDependenciesRow, HostsRow } from './api';
import { onRetiredHosts, singleHomed } from './hosts';

const host = (name: string, runsOn: string | null = null, state: HostsRow['state'] = 'InUse'): HostsRow => ({
    id: name,
    name,
    kind: runsOn === null ? 'Physical' : 'Virtual',
    operatingSystem: null,
    runsOn,
    space: null,
    provider: null,
    owner: 'IT',
    state,
    operatingSystemsHostsWhere: false,
    type: null,
});
const application = (name: string, hosts: string[], state: ApplicationsRow['state'] = 'InUse'): ApplicationsRow => ({
    id: name,
    name,
    system: 'TMS',
    maker: null,
    release: null,
    hosts,
    owner: 'IT',
    state,
    systemHostsApplicationHostsWhere: state === 'InUse',
    frameworks: [],
    characteristics: [],
    frameworksApplicationsWhere: state === 'InUse',
    makersApplicationsWhere: state !== 'Retired',
});
const store = (name: string, hosts: string[]): DataStoresRow => ({
    id: name,
    name,
    engine: null,
    frameworksDataStoresWhere: true,
    system: 'TMS',
    kind: 'Database',
    technology: null,
    hosts,
    owner: 'IT',
    state: 'InUse',
    systemHostsStoreHostsWhere: true,
    type: null,
    characteristics: [],
});

describe('on retired hosts', () => {
    it('lists the applications and data stores in use on a host no longer used (D-28); hosts are the server’s (D-31)', () => {
        const hosts = [
            host('esx-old', null, 'Retired'),
            host('esx-01'),
            host('tms-app-01', 'esx-old'),
            host('tms-app-02', 'esx-01'),
            host('gone-vm', 'esx-old', 'Retired'),
        ];
        expect(
            onRetiredHosts(
                hosts,
                [application('TMS core', ['tms-app-02', 'gone-vm']), application('Old client', ['gone-vm'], 'Retired')],
                [store('TMS database', ['esx-old'])],
            ),
        ).toEqual([
            { kind: 'application', id: 'TMS core', name: 'TMS core', host: 'gone-vm' },
            { kind: 'store', id: 'TMS database', name: 'TMS database', host: 'esx-old' },
        ]);
    });
});

// D-75: a host single-homed for power or the network
describe('single-homed hosts', () => {
    const piece = (
        name: string,
        supplies: EquipmentListRow['supplies'],
        redundantWith: string | null = null,
        state: EquipmentListRow['state'] = 'InUse',
    ) => ({ id: name, name, supplies, redundantWith, state, dependsOn: [] }) as unknown as EquipmentListRow;
    const dependent = (name: string, dependsOn: string[], state: HostDependenciesRow['state'] = 'InUse') =>
        ({ id: name, name, kind: 'Physical', dependsOn, state }) as unknown as HostDependenciesRow;
    const equipment = [
        piece('pdu-a', 'Power', 'pdu-b'),
        piece('pdu-b', 'Power'),
        piece('pdu-c', 'Power'),
        piece('sw-1', 'Network', 'sw-2'),
        piece('sw-2', 'Network'),
        piece('san', 'Storage'),
    ];

    it('names a host on one PDU, or on one of a pair only, and not one on both of a pair', () => {
        expect(
            singleHomed(
                [
                    dependent('esx-01', ['pdu-a', 'pdu-b', 'sw-1', 'sw-2', 'san']),
                    dependent('esx-02', ['pdu-a', 'sw-1']),
                    dependent('esx-03', ['pdu-c']),
                    dependent('esx-04', []),
                    dependent('old', ['pdu-c'], 'Retired'),
                ],
                equipment,
            ),
        ).toEqual([
            { id: 'esx-02', name: 'esx-02', supply: 'Network', via: ['sw-1'] },
            { id: 'esx-02', name: 'esx-02', supply: 'Power', via: ['pdu-a'] },
            { id: 'esx-03', name: 'esx-03', supply: 'Power', via: ['pdu-c'] },
        ]);
    });

    it('counts two unpaired PDUs, or a partner no longer used, as single-homed', () => {
        expect(
            singleHomed(
                [dependent('esx-05', ['pdu-b', 'pdu-c']), dependent('esx-06', ['sw-1', 'sw-2'])],
                [...equipment.filter((e) => e.id !== 'sw-2'), piece('sw-2', 'Network', null, 'Retired')],
            ).map((s) => `${s.name}/${s.supply}`),
        ).toEqual(['esx-05/Power', 'esx-06/Network']);
    });
});
