import { describe, expect, it } from 'vitest';
import type { ApplicationsRow, DataStoresRow, HostsRow } from './api';
import { onRetiredHosts } from './hosts';

const host = (name: string, runsOn: string | null = null, state: HostsRow['state'] = 'InUse'): HostsRow => ({
    id: name,
    name,
    kind: runsOn === null ? 'Physical' : 'Virtual',
    operatingSystem: null,
    runsOn,
    space: null,
    provider: null,
    region: null,
    owner: 'IT',
    state,
    operatingSystemsHostsWhere: false,
});
const application = (name: string, hosts: string[], state: ApplicationsRow['state'] = 'InUse'): ApplicationsRow => ({
    id: name,
    name,
    system: 'TMS',
    vendor: null,
    release: null,
    hosts,
    owner: 'IT',
    state,
    systemHostsApplicationHostsWhere: state === 'InUse',
    frameworks: [],
    frameworksApplicationsWhere: state === 'InUse',
});
const store = (name: string, hosts: string[]): DataStoresRow => ({
    id: name,
    name,
    system: 'TMS',
    kind: 'Database',
    technology: null,
    hosts,
    owner: 'IT',
    state: 'InUse',
    systemHostsStoreHostsWhere: true,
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
