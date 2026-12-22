<!--
  @component
  The interfaces as a table to edit in place (D-121, D-122, `#/interfaces/table`), for editors: the lists its cells name,
  and the shared table (`table/EditTable.svelte`) over the interfaces spec (`interfacetable.ts`).
-->
<script lang="ts">
    import type { Page } from '@clorat/tarol-client';
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import {
        requests,
        type ApplicationsRow,
        type DataCategoriesRow,
        type DataStoresRow,
        type DevicesRow,
        type InterfacesRow,
        type ManagementRolesRow,
        type TeamsRow,
    } from './api';
    import { spec, valuesOfRow, type Names } from './interfacetable';
    import EditTable from './table/EditTable.svelte';
    import TablePage from './table/TablePage.svelte';

    const t = getMessages();
    let retired = $state(false);
    const interfaces = query<Page<InterfacesRow>>(() => requests.interfaces({ limit: 200 }));
    const devices = query<Page<DevicesRow>>(() => requests.devices({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const dataStores = query<Page<DataStoresRow>>(() => requests.dataStores({ limit: 200 }));
    const categories = query<Page<DataCategoriesRow>>(() => requests.dataCategories({ limit: 200 }));
    const teams = query<Page<TeamsRow>>(() => requests.teams({ limit: 200 }));
    const roles = query<Page<ManagementRolesRow>>(() => requests.managementRoles({ limit: 200 }));
    const reads = [interfaces, devices, applications, dataStores, categories, teams, roles];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    // what names are matched against; retired components, categories, teams and roles stay so old rows still show names
    const names: Names = $derived({
        components: [
            ...(devices.value?.items ?? []).map((d) => ({ id: d.id, name: d.name, kind: 'device' as const })),
            ...(applications.value?.items ?? []).map((a) => ({ id: a.id, name: a.name, kind: 'application' as const })),
            ...(dataStores.value?.items ?? []).map((d) => ({ id: d.id, name: d.name, kind: 'dataStore' as const })),
        ],
        categories: named(categories.value?.items),
        teams: named(teams.value?.items),
        roles: named(roles.value?.items),
        kinds: (['Automatic', 'FileTransfer', 'ManualEntry', 'Email', 'Paper'] as const).map((k) => ({
            id: k,
            name: t(`enum.TransferKind.${k}`),
        })),
        frequencies: (['OnDemand', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly'] as const).map((f) => ({
            id: f,
            name: t(`enum.TransferFrequency.${f}`),
        })),
        activeCategories: named(categories.value?.items.filter((c) => c.state === 'Active')),
        activeTeams: named(teams.value?.items.filter((x) => x.state === 'Active')),
        activeRoles: named(roles.value?.items.filter((x) => x.state === 'Active')),
        external: t('table.external'),
    });
    const rows = $derived(
        (interfaces.value?.items ?? [])
            .filter((r) => retired || r.state === 'Active')
            .map((r) => ({ key: r.id, values: valuesOfRow(r), editable: r.state !== 'Retired' })),
    );
</script>

<TablePage title={t('table.title')} back="#/interfaces" {reads} bind:retired retiredLabel={t('table.retired')}>
    <EditTable {spec} {names} {rows} caption={t('table.title')} />
</TablePage>
