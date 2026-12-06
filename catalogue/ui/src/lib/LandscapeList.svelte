<!--
  @component
  A list of the landscape: tarol-components' ListScreen over rows in memory (filters with "All", search, sortable headers,
  "n of m", CSV of the rows shown), with the catalogue's cells: a link to the detail page and a status mark.
-->
<script lang="ts" generics="T">
    import { ListScreen, type Column, type SortDirection } from '@clorat/tarol-components';
    import type { TableColumn, TableFilter } from './table';

    interface Props {
        title: string;
        rows: readonly T[];
        columns: readonly TableColumn<T>[];
        filters: readonly TableFilter<T>[];
        /** The column sorted first, in its `sortFirst` direction. */
        sort: string;
        rowKey: (row: T) => string;
        /** The CSV file's name without extension. */
        file: string;
    }

    const { title, rows, columns, filters, sort: initialSort, rowKey, file }: Props = $props();

    // undefined until a header is clicked: the list starts at its default sort
    let sort = $state<string | undefined>(undefined);
    let direction = $state<SortDirection | undefined>(undefined);
    const byKey = $derived(new Map(columns.map((c) => [c.key, c])));
    const sortKey = $derived(sort ?? initialSort);
    const sortDirection = $derived(direction ?? byKey.get(initialSort)?.sortFirst ?? 'ascending');
</script>

<ListScreen
    {title}
    {rows}
    {columns}
    {filters}
    rowKey={(r: T) => rowKey(r)}
    csv={file}
    bind:sort={() => sortKey, (v) => (sort = v)}
    bind:sortDirection={() => sortDirection, (v) => (direction = v)}
>
    {#snippet cell(row: T, column: Column)}
        {@const c = byKey.get(column.key)}
        {#if c}
            {@const tone = c.tone?.(row)}
            {#if tone}<span class="tone tone-{tone}" aria-hidden="true"></span>{/if}
            {@const href = c.href?.(row)}
            {#if href}
                <a class:wrap={c.wrap} {href}>{c.text(row)}</a>
            {:else}
                <span class:wrap={c.wrap}>{c.text(row)}</span>
            {/if}
        {/if}
    {/snippet}
</ListScreen>

<style>
    .wrap {
        white-space: normal;
    }
    .tone {
        display: inline-block;
        inline-size: 0.6rem;
        block-size: 0.6rem;
        border-radius: 50%;
        margin-inline-end: var(--t-space-2);
    }
    .tone-ok {
        background: var(--t-color-success);
    }
    .tone-warn {
        background: var(--t-color-warning);
    }
    .tone-bad {
        background: var(--t-color-danger);
    }
    .tone-muted {
        background: var(--t-color-border-strong);
    }
</style>
