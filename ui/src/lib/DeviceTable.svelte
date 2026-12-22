<!--
  @component
  The devices as a table to edit in place (D-126, `#/devices/table`), for editors: the lists its cells name, and the shared
  table (`table/EditTable.svelte`) over the devices spec (`devicetable.ts`).
-->
<script lang="ts">
    import type { Page } from '@clorat/tarol-client';
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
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
    const devices = query<Page<DevicesRow>>(() => requests.devices({ limit: 200 }));
    const systems = query<Page<TechnicalSystemsRow>>(() => requests.technicalSystems({ limit: 200 }));
    const makers = query<Page<MakersRow>>(() => requests.makers({ limit: 200 }));
    const spaces = query<Page<SpacesRow>>(() => requests.spaces({ limit: 200 }));
    const segments = query<Page<SegmentsRow>>(() => requests.segments({ limit: 200 }));
    const teams = query<Page<TeamsRow>>(() => requests.teams({ limit: 200 }));
    const reads = [devices, systems, makers, spaces, segments, teams];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    const names: Names = $derived({
        systems: named(systems.value?.items),
        kinds: (['Sensor', 'Printer', 'Scale', 'Scanner', 'Controller', 'Terminal', 'Other'] as const).map((k) => ({
            id: k,
            name: t(`enum.DeviceKind.${k}`),
        })),
        makers: named(makers.value?.items),
        spaces: named(spaces.value?.items),
        segments: named(segments.value?.items),
        teams: named(teams.value?.items),
        activeSystems: named(systems.value?.items.filter((x) => x.state !== 'Retired')),
        activeMakers: named(makers.value?.items.filter((x) => x.state === 'Active')),
        activeSpaces: named(spaces.value?.items.filter((x) => x.state === 'Active')),
        activeSegments: named(segments.value?.items.filter((x) => x.state === 'Active')),
        activeTeams: named(teams.value?.items.filter((x) => x.state === 'Active')),
    });
    const rows = $derived(
        (devices.value?.items ?? [])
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
