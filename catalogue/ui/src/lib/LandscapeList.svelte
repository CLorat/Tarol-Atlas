<!--
  @component
  A list of the landscape: tarol-components' ListScreen over rows in memory (filters with "All", search, sortable headers,
  "n of m", CSV of the rows shown), with the catalogue's cells: a link to the detail page and a status mark. The model's
  tabs of the list it stands for (`tab … where state = Active` in screens.tarol) are "All" and a tab each: a tab keeps the
  rows its fixed values pick, through the filter of the same key, and hides that filter, as ScreenList does over a server
  list (ListScreen takes no tabs: Tarol-Svelte 16, docs/upstream-suggestions.md).
-->
<script lang="ts" generics="T">
    import { getScreenContext, ListScreen, type Column, type SortDirection } from '@clorat/tarol-components';
    import { getMessages, Tabs } from '@clorat/tarol-design';
    import type { Snapshot } from './landscape';
    import type { ListDefinition } from './lists';

    interface Props {
        /** The list: title, rows over the snapshot, columns, filters and the column sorted first. */
        definition: ListDefinition<T>;
        snapshot: Snapshot;
        /** The CSV file's name without extension. */
        file: string;
        /** The model's list it stands for (`systems`): its tabs. */
        read?: string | undefined;
    }

    const { definition, snapshot, file, read }: Props = $props();
    const t = getMessages();
    const ctx = getScreenContext();
    const { title, columns, filters: allFilters, sort: initialSort, rowKey } = $derived(definition);
    const tabs = $derived(ctx.app.screens.flatMap((s) => s.reads).find((r) => r.request === read)?.tabs ?? []);
    let tab = $state('*');
    // a tab's fixed values (a set filter's as a set), each kept through the list's filter of that key
    const fixed = $derived(
        Object.entries(tabs.find((x) => x.key === tab)?.query ?? {}).map(([key, v]) => ({
            filter: allFilters.find((f) => f.key === key),
            values: (Array.isArray(v) ? v : [v]).map(String),
        })),
    );
    const filters = $derived(allFilters.filter((f) => !fixed.some((x) => x.filter === f)));
    const rows = $derived(
        definition
            .rows(snapshot)
            .filter((r) =>
                fixed.every(({ filter, values }) => filter?.values(r).some((v) => values.includes(v)) ?? true),
            ),
    );

    // undefined until a header is clicked: the list starts at its default sort
    let sort = $state<string | undefined>(undefined);
    let direction = $state<SortDirection | undefined>(undefined);
    const byKey = $derived(new Map(columns.map((c) => [c.key, c])));
    const sortKey = $derived(sort ?? initialSort);
    const sortDirection = $derived(direction ?? byKey.get(initialSort)?.sortFirst ?? 'ascending');
</script>

{#if tabs.length > 0}
    <Tabs
        tabs={[
            { id: '*', label: t('ui.allRows') },
            ...tabs.map((x) => ({ id: x.key, label: ctx.texts[x.label] ?? x.key })),
        ]}
        bind:selected={tab}
        label={title}
    >
        {@render page()}
    </Tabs>
{:else}
    {@render page()}
{/if}

{#snippet page()}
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
{/snippet}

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
