<!--
  @component
  The hosts as a table to edit in place (D-127, `#/hosts/table`), for editors: the lists its cells name, and the shared table
  (`table/EditTable.svelte`) over the hosts spec (`hosttable.ts`).
-->
<script lang="ts">
    import type { Page } from '@clorat/tarol-client';
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import {
        requests,
        type HostTableRow,
        type HostTypesRow,
        type OperatingSystemsRow,
        type SegmentsRow,
        type SpacesRow,
        type TeamsRow,
        type VendorsRow,
    } from './api';
    import { spec, valuesOfRow, type Names } from './hosttable';
    import EditTable from './table/EditTable.svelte';
    import TablePage from './table/TablePage.svelte';

    const t = getMessages();
    let retired = $state(false);
    // the table's own list (segments and IP address too); the hosts' names for Runs on come from the same rows
    const hosts = query<Page<HostTableRow>>(() => requests.hostTable({ limit: 200 }));
    const types = query<Page<HostTypesRow>>(() => requests.hostTypes({ limit: 200 }));
    const systems = query<Page<OperatingSystemsRow>>(() => requests.operatingSystems({ limit: 200 }));
    const spaces = query<Page<SpacesRow>>(() => requests.spaces({ limit: 200 }));
    const vendors = query<Page<VendorsRow>>(() => requests.vendors({ limit: 200 }));
    const segments = query<Page<SegmentsRow>>(() => requests.segments({ limit: 200 }));
    const teams = query<Page<TeamsRow>>(() => requests.teams({ limit: 200 }));
    const reads = [hosts, types, systems, spaces, vendors, segments, teams];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    const names: Names = $derived({
        kinds: (['Physical', 'Virtual', 'Cloud', 'Container', 'Cluster'] as const).map((k) => ({
            id: k,
            name: t(`enum.HostKind.${k}`),
        })),
        types: named(types.value?.items),
        systems: named(systems.value?.items),
        hosts: named(hosts.value?.items),
        spaces: named(spaces.value?.items),
        vendors: named(vendors.value?.items),
        segments: named(segments.value?.items),
        teams: named(teams.value?.items),
        activeTypes: named(types.value?.items.filter((x) => x.state === 'Active')),
        activeSystems: named(systems.value?.items.filter((x) => x.state === 'Active')),
        activeHosts: named(hosts.value?.items.filter((x) => x.state !== 'Retired')),
        activeSpaces: named(spaces.value?.items.filter((x) => x.state === 'Active')),
        activeVendors: named(vendors.value?.items.filter((x) => x.state === 'Active')),
        activeSegments: named(segments.value?.items.filter((x) => x.state === 'Active')),
        activeTeams: named(teams.value?.items.filter((x) => x.state === 'Active')),
    });
    const rows = $derived(
        (hosts.value?.items ?? [])
            .filter((r) => retired || r.state !== 'Retired')
            .map((r) => ({ key: r.id, values: valuesOfRow(r), editable: r.state !== 'Retired' })),
    );
</script>

<TablePage title={t('table.hosts.title')} back="#/hosts" {reads} bind:retired retiredLabel={t('table.hosts.retired')}>
    <EditTable {spec} {names} {rows} caption={t('table.hosts.title')} />
</TablePage>
