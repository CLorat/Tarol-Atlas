<!--
  @component
  The applications as a table to edit in place (D-123, `#/applications/table`), for editors: the lists its cells name, and
  the shared table (`table/EditTable.svelte`) over the applications spec (`applicationtable.ts`).
-->
<script lang="ts">
    import type { Page } from '@clorat/tarol-client';
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import {
        requests,
        type ApplicationsRow,
        type CharacteristicsRow,
        type FrameworksRow,
        type HostsRow,
        type MakersRow,
        type TeamsRow,
        type TechnicalSystemsRow,
    } from './api';
    import { spec, valuesOfRow, type Names } from './applicationtable';
    import EditTable from './table/EditTable.svelte';
    import TablePage from './table/TablePage.svelte';

    const t = getMessages();
    let retired = $state(false);
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const systems = query<Page<TechnicalSystemsRow>>(() => requests.technicalSystems({ limit: 200 }));
    const makers = query<Page<MakersRow>>(() => requests.makers({ limit: 200 }));
    const hosts = query<Page<HostsRow>>(() => requests.hosts({ limit: 200 }));
    const frameworks = query<Page<FrameworksRow>>(() => requests.frameworks({ limit: 200 }));
    const characteristics = query<Page<CharacteristicsRow>>(() => requests.characteristics({ limit: 200 }));
    const teams = query<Page<TeamsRow>>(() => requests.teams({ limit: 200 }));
    const reads = [applications, systems, makers, hosts, frameworks, characteristics, teams];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    // all of each list names a row's cells (a retired one too); what is in use is offered
    const names: Names = $derived({
        systems: named(systems.value?.items),
        makers: named(makers.value?.items),
        hosts: named(hosts.value?.items),
        frameworks: named(frameworks.value?.items),
        characteristics: named(characteristics.value?.items),
        teams: named(teams.value?.items),
        activeSystems: named(systems.value?.items.filter((x) => x.state !== 'Retired')),
        activeMakers: named(makers.value?.items.filter((x) => x.state === 'Active')),
        activeHosts: named(hosts.value?.items.filter((x) => x.state !== 'Retired')),
        activeFrameworks: named(frameworks.value?.items.filter((x) => x.state === 'Active')),
        activeCharacteristics: named(characteristics.value?.items.filter((x) => x.state === 'Active')),
        activeTeams: named(teams.value?.items.filter((x) => x.state === 'Active')),
    });
    const rows = $derived(
        (applications.value?.items ?? [])
            .filter((r) => retired || r.state !== 'Retired')
            .map((r) => ({ key: r.id, values: valuesOfRow(r), editable: r.state !== 'Retired' })),
    );
</script>

<TablePage
    title={t('table.applications.title')}
    back="#/applications"
    {reads}
    bind:retired
    retiredLabel={t('table.applications.retired')}
>
    <EditTable {spec} {names} {rows} caption={t('table.applications.title')} />
</TablePage>
