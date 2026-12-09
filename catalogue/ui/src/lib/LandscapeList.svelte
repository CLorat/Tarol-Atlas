<!--
  @component
  A list of the landscape: tarol-components' ListScreen over rows in memory (filters with "All", search, sortable headers,
  "n of m", CSV of the rows shown, the model's tabs of the list it stands for), with the catalogue's cells: a link to the
  detail page and a status mark.
-->
<script lang="ts" generics="T">
    import { getScreenContext, ListScreen, type Column, type SortDirection } from '@clorat/tarol-components';
    import type { Snapshot } from './landscape';
    import type { ListDefinition } from './lists';

    interface Props {
        /** The list: title, rows over the snapshot, columns, filters and the column sorted first. */
        definition: ListDefinition<T>;
        snapshot: Snapshot;
        /** The CSV file's name without extension. */
        file: string;
        /** The model's list it stands for (`systems`): its tabs (`tab … where state = Active` in screens.tarol). */
        read?: string | undefined;
    }

    const { definition, snapshot, file, read }: Props = $props();
    const ctx = getScreenContext();
    const { title, columns, filters, sort: initialSort, rowKey } = $derived(definition);
    const tabs = $derived(ctx.app.screens.flatMap((s) => s.reads).find((r) => r.request === read)?.tabs ?? []);
    const rows = $derived(definition.rows(snapshot));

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
    {tabs}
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
