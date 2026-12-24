<!--
  @component
  The applications as a table to edit in place (D-123, `#/applications/table`), for editors: the lists its cells name, and
  the shared table (`table/EditTable.svelte`) over the applications spec (`applicationtable.ts`).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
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
    const applications = all<ApplicationsRow>(() => requests.applications());
    const systems = all<TechnicalSystemsRow>(() => requests.technicalSystems());
    const makers = all<MakersRow>(() => requests.makers());
    const hosts = all<HostsRow>(() => requests.hosts());
    const frameworks = all<FrameworksRow>(() => requests.frameworks());
    const characteristics = all<CharacteristicsRow>(() => requests.characteristics());
    const teams = all<TeamsRow>(() => requests.teams());
    const reads = [applications, systems, makers, hosts, frameworks, characteristics, teams];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    // all of each list names a row's cells (a retired one too); what is in use is offered
    const names: Names = $derived({
        systems: named(systems.items),
        makers: named(makers.items),
        hosts: named(hosts.items),
        frameworks: named(frameworks.items),
        characteristics: named(characteristics.items),
        teams: named(teams.items),
        activeSystems: named(systems.items.filter((x) => x.state !== 'Retired')),
        activeMakers: named(makers.items.filter((x) => x.state === 'Active')),
        activeHosts: named(hosts.items.filter((x) => x.state !== 'Retired')),
        activeFrameworks: named(frameworks.items.filter((x) => x.state === 'Active')),
        activeCharacteristics: named(characteristics.items.filter((x) => x.state === 'Active')),
        activeTeams: named(teams.items.filter((x) => x.state === 'Active')),
    });
    const rows = $derived(
        applications.items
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
