<!--
  @component
  The devices as a table to edit in place (D-126, `#/devices/table`), for editors: the lists its cells name, and the shared
  table (`table/EditTable.svelte`) over the devices spec (`devicetable.ts`).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import {
        requests,
        type DevicesRow,
        type MakersRow,
        type SegmentsRow,
        type SpacesRow,
        type TeamsRow,
        type TechnicalSystemsRow,
    } from './api';
    import { spec, valuesOfRow, type Names } from './devicetable';
    import EditTable from './table/EditTable.svelte';
    import TablePage from './table/TablePage.svelte';

    const t = getMessages();
    let retired = $state(false);
    const devices = all<DevicesRow>(() => requests.devices());
    const systems = all<TechnicalSystemsRow>(() => requests.technicalSystems());
    const makers = all<MakersRow>(() => requests.makers());
    const spaces = all<SpacesRow>(() => requests.spaces());
    const segments = all<SegmentsRow>(() => requests.segments());
    const teams = all<TeamsRow>(() => requests.teams());
    const reads = [devices, systems, makers, spaces, segments, teams];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    const names: Names = $derived({
        systems: named(systems.items),
        kinds: (['Sensor', 'Printer', 'Scale', 'Scanner', 'Controller', 'Terminal', 'Other'] as const).map((k) => ({
            id: k,
            name: t(`enum.DeviceKind.${k}`),
        })),
        makers: named(makers.items),
        spaces: named(spaces.items),
        segments: named(segments.items),
        teams: named(teams.items),
        activeSystems: named(systems.items.filter((x) => x.state !== 'Retired')),
        activeMakers: named(makers.items.filter((x) => x.state === 'Active')),
        activeSpaces: named(spaces.items.filter((x) => x.state === 'Active')),
        activeSegments: named(segments.items.filter((x) => x.state === 'Active')),
        activeTeams: named(teams.items.filter((x) => x.state === 'Active')),
    });
    const rows = $derived(
        devices.items
            .filter((r) => retired || r.state !== 'Retired')
            .map((r) => ({ key: r.id, values: valuesOfRow(r), editable: r.state !== 'Retired' })),
    );
</script>

<TablePage
    title={t('table.devices.title')}
    back="#/devices"
    {reads}
    bind:retired
    retiredLabel={t('table.devices.retired')}
>
    <EditTable {spec} {names} {rows} caption={t('table.devices.title')} />
</TablePage>
