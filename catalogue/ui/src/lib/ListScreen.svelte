<!--
  @component
  A list over rows in memory: filters (one choice each), a search over every column's text, sortable headers, the number
  of rows shown, and a CSV of exactly what is shown. The table is tarol-components' DataTable.
-->
<script lang="ts" generics="T">
    import { DataTable, type Column } from '@clorat/tarol-components';
    import { Button, getMessages, Select, TextField } from '@clorat/tarol-design';
    import { rowsList } from './rows-list';
    import { choices, direction, toCsv, view, type TableColumn, type TableFilter } from './table';

    interface Props {
        title: string;
        rows: readonly T[];
        columns: readonly TableColumn<T>[];
        filters: readonly TableFilter<T>[];
        sort: string;
        rowKey: (row: T) => string;
        /** The CSV file's name without extension. */
        file: string;
        loading: boolean;
    }

    let { title, rows, columns, filters, sort: initialSort, rowKey, file, loading }: Props = $props();
    const t = getMessages();

    let sort = $state<string | undefined>(undefined);
    const sortKey = $derived(sort ?? initialSort);
    let search = $state<string | null>('');
    let chosen = $state<Record<string, string | null>>({});

    const shown = $derived(view(rows, columns, filters, chosen, search ?? '', sortKey));
    const tableColumns: Column[] = $derived(
        columns.map((c) => ({
            key: c.key,
            header: c.header,
            ...(c.sortBy ? { sort: { value: c.key, direction: direction(c, rows[0]) } } : {}),
            ...(c.align ? { align: c.align } : {}),
        })),
    );
    const byKey = $derived(new Map(columns.map((c) => [c.key, c])));
    const list = rowsList(
        () => shown,
        () => loading,
    );

    function download(): void {
        // a byte order mark, so spreadsheet programs read the file as UTF-8
        const blob = new Blob(['﻿', toCsv(columns, shown)], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${file}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }
</script>

<section class="list" aria-labelledby="list-title">
    <header>
        <h1 id="list-title">{title}</h1>
        <p class="count" aria-live="polite">
            {t('list.count', { shown: shown.length, total: rows.length })}
        </p>
        <Button variant="secondary" onclick={download}>{t('list.csv')}</Button>
    </header>
    <div class="filters">
        <TextField label={t('list.search')} type="search" bind:value={search} />
        {#each filters as f (f.key)}
            <!-- tarol-design's Select has no "any" entry (its empty entry is a disabled placeholder): '*' stands for all -->
            <Select
                label={f.label}
                options={[{ value: '*', label: t('list.all') }, ...choices(f, rows)]}
                bind:value={() => chosen[f.key] ?? '*', (v) => (chosen[f.key] = v === '*' ? null : v)}
            />
        {/each}
    </div>
    {#if shown.length === 0}
        <p class="empty">{t('list.empty')}</p>
    {:else}
        <DataTable
            {list}
            columns={tableColumns}
            caption={title}
            rowKey={(r: T) => rowKey(r)}
            bind:sort={() => sortKey, (v) => (sort = v)}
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
        </DataTable>
    {/if}
</section>

<style>
    header {
        display: flex;
        align-items: baseline;
        gap: var(--t-space-4);
        flex-wrap: wrap;
    }
    h1 {
        margin: 0;
        font-size: var(--t-text-xl);
    }
    .count {
        margin: 0;
        margin-inline-end: auto;
        color: var(--t-color-fg-muted);
    }
    .filters {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
        gap: var(--t-space-3);
        margin-block: var(--t-space-4);
    }
    .empty {
        color: var(--t-color-fg-muted);
    }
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
