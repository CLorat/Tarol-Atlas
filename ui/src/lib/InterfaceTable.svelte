<!--
  @component
  The interfaces as a table to edit in place (D-121, D-122, `#/interfaces/table`), for editors: the lists its cells name,
  and the shared table (`table/EditTable.svelte`) over the interfaces spec (`interfacetable.ts`).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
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
    const interfaces = all<InterfacesRow>(() => requests.interfaces());
    const devices = all<DevicesRow>(() => requests.devices());
    const applications = all<ApplicationsRow>(() => requests.applications());
    const dataStores = all<DataStoresRow>(() => requests.dataStores());
    const categories = all<DataCategoriesRow>(() => requests.dataCategories());
    const teams = all<TeamsRow>(() => requests.teams());
    const roles = all<ManagementRolesRow>(() => requests.managementRoles());
    const reads = [interfaces, devices, applications, dataStores, categories, teams, roles];

    const named = (items: readonly { id: string; name: string }[] | undefined) =>
        (items ?? []).map((x) => ({ id: x.id, name: x.name }));
    // what names are matched against; retired components, categories, teams and roles stay so old rows still show names
    const names: Names = $derived({
        components: [
            ...devices.items.map((d) => ({ id: d.id, name: d.name, kind: 'device' as const })),
            ...applications.items.map((a) => ({ id: a.id, name: a.name, kind: 'application' as const })),
            ...dataStores.items.map((d) => ({ id: d.id, name: d.name, kind: 'dataStore' as const })),
        ],
        categories: named(categories.items),
        teams: named(teams.items),
        roles: named(roles.items),
        kinds: (['Automatic', 'FileTransfer', 'ManualEntry', 'Email', 'Paper'] as const).map((k) => ({
            id: k,
            name: t(`enum.TransferKind.${k}`),
        })),
        frequencies: (['OnDemand', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly'] as const).map((f) => ({
            id: f,
            name: t(`enum.TransferFrequency.${f}`),
        })),
        activeCategories: named(categories.items.filter((c) => c.state === 'Active')),
        activeTeams: named(teams.items.filter((x) => x.state === 'Active')),
        activeRoles: named(roles.items.filter((x) => x.state === 'Active')),
        external: t('table.external'),
    });
    const rows = $derived(
        interfaces.items
            .filter((r) => retired || r.state === 'Active')
            .map((r) => ({ key: r.id, values: valuesOfRow(r), editable: r.state !== 'Retired' })),
    );
</script>

<TablePage title={t('table.title')} back="#/interfaces" {reads} bind:retired retiredLabel={t('table.retired')}>
    <EditTable {spec} {names} {rows} caption={t('table.title')} />
</TablePage>
