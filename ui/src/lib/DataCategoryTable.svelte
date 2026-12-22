<!--
  @component
  The data categories as a table to edit in place (D-124, `#/data-categories/table`), for editors: the shared table
  (`table/EditTable.svelte`) over the data categories spec (`datacategorytable.ts`).
-->
<script lang="ts">
    import type { Page } from '@clorat/tarol-client';
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import { requests, type DataCategoriesRow } from './api';
    import { spec, valuesOfRow, type Names } from './datacategorytable';
    import EditTable from './table/EditTable.svelte';
    import TablePage from './table/TablePage.svelte';

    const t = getMessages();
    let retired = $state(false);
    const categories = query<Page<DataCategoriesRow>>(() => requests.dataCategories({ limit: 200 }));
    const names: Names = $derived({
        subjects: (['Employees', 'Drivers', 'Customers', 'SuppliersStaff', 'OtherSubjects'] as const).map((s) => ({
            id: s,
            name: t(`enum.DataSubject.${s}`),
        })),
        yes: t('table.yes'),
        no: t('table.no'),
    });
    const rows = $derived(
        (categories.value?.items ?? [])
            .filter((r) => retired || r.state === 'Active')
            .map((r) => ({ key: r.id, values: valuesOfRow(r), editable: r.state === 'Active' })),
    );
</script>

<TablePage
    title={t('table.categories.title')}
    back="#/data-categories"
    reads={[categories]}
    bind:retired
    retiredLabel={t('table.categories.retired')}
>
    <EditTable {spec} {names} {rows} caption={t('table.categories.title')} />
</TablePage>
