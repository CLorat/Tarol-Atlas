<!--
  @component
  The hosts as a table to edit in place (D-127, `#/hosts/table`), for editors: the lists its cells name, and the shared table
  (`table/EditTable.svelte`) over the hosts spec (`hosttable.ts`).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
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
    const hosts = all<HostTableRow>(() => requests.hostTable());
    const types = all<HostTypesRow>(() => requests.hostTypes());
    const systems = all<OperatingSystemsRow>(() => requests.operatingSystems());
    const spaces = all<SpacesRow>(() => requests.spaces());
    const vendors = all<VendorsRow>(() => requests.vendors());
    const segments = all<SegmentsRow>(() => requests.segments());
    const teams = all<TeamsRow>(() => requests.teams());
    const reads = [hosts, types, systems, spaces, vendors, segments, teams];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    const names: Names = $derived({
        kinds: (['Physical', 'Virtual', 'Cloud', 'Container', 'Cluster'] as const).map((k) => ({
            id: k,
            name: t(`enum.HostKind.${k}`),
        })),
        types: named(types.items),
        systems: named(systems.items),
        hosts: named(hosts.items),
        spaces: named(spaces.items),
        vendors: named(vendors.items),
        segments: named(segments.items),
        teams: named(teams.items),
        activeTypes: named(types.items.filter((x) => x.state === 'Active')),
        activeSystems: named(systems.items.filter((x) => x.state === 'Active')),
        activeHosts: named(hosts.items.filter((x) => x.state !== 'Retired')),
        activeSpaces: named(spaces.items.filter((x) => x.state === 'Active')),
        activeVendors: named(vendors.items.filter((x) => x.state === 'Active')),
        activeSegments: named(segments.items.filter((x) => x.state === 'Active')),
        activeTeams: named(teams.items.filter((x) => x.state === 'Active')),
    });
    const rows = $derived(
        hosts.items
            .filter((r) => retired || r.state !== 'Retired')
            .map((r) => ({ key: r.id, values: valuesOfRow(r), editable: r.state !== 'Retired' })),
    );
</script>

<TablePage title={t('table.hosts.title')} back="#/hosts" {reads} bind:retired retiredLabel={t('table.hosts.retired')}>
    <EditTable {spec} {names} {rows} caption={t('table.hosts.title')} />
</TablePage>
