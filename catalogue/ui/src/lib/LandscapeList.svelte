<!--
  @component
  A list of the landscape: tarol-components' ListScreen over rows in memory (filters with "All", search, sortable headers,
  "n of m", CSV of the rows shown, the model's tabs of the list it stands for), with the catalogue's cells: a link to the
  detail page and a status mark. What a person chooses is in the URL (url-state.ts), and a list of systems or components
  offers "Show on map".
-->
<script lang="ts" generics="T">
    import { getScreenContext, ListScreen, type Column, type SortDirection } from '@clorat/tarol-components';
    import { getMessages } from '@clorat/tarol-design';
    import { untrack } from 'svelte';
    import type { Snapshot } from './landscape';
    import type { ListDefinition } from './lists';
    import { readState, writeState, type ListState } from './url-state';

    interface Props {
        /** The list: title, rows over the snapshot, columns, filters, the column sorted first and the model's list. */
        definition: ListDefinition<T>;
        snapshot: Snapshot;
        /** The CSV file's name without extension. */
        file: string;
    }

    const { definition, snapshot, file }: Props = $props();
    const ctx = getScreenContext();
    const t = getMessages();
    const { title, columns, filters, sort: initialSort, rowKey } = $derived(definition);
    const tabs = $derived(
        ctx.app.screens.flatMap((s) => s.reads).find((r) => r.request === definition.read)?.tabs ?? [],
    );
    const rows = $derived(definition.rows(snapshot));

    // the state the URL holds for this list (the defaults for another list's or none); a page is made per list
    const start = untrack(() => readState(location.search, definition as ListDefinition<unknown>));
    let chosen = $state<Readonly<Record<string, string | null>>>(start.chosen);
    let search = $state<string | null>(start.search);
    let tab = $state(start.tab);
    // undefined until a header is clicked: the list starts at its default sort
    let sort = $state<string | undefined>(start.sort);
    let direction = $state<SortDirection | undefined>(start.direction);
    const byKey = $derived(new Map(columns.map((c) => [c.key, c])));
    const sortKey = $derived(sort ?? initialSort);
    const sortDirection = $derived(direction ?? byKey.get(initialSort)?.sortFirst ?? 'ascending');
    const current: ListState = $derived({ chosen, search: search ?? '', sort, direction, tab });

    // the URL follows the state without a history entry per keystroke; ScreenApp's route (the hash) stays
    $effect(() => {
        const query = writeState(definition as ListDefinition<unknown>, current);
        if (query !== location.search)
            history.replaceState(history.state, '', `${location.pathname}${query}${location.hash}`);
    });

    // the map highlights the systems of the rows shown (SystemMap reads `show=map`)
    function showOnMap(e: MouseEvent): void {
        e.preventDefault();
        const query = writeState(definition as ListDefinition<unknown>, current, true);
        history.replaceState(history.state, '', `${location.pathname}${query}${location.hash}`);
        location.hash = '#/map';
    }
</script>

{#if definition.systemsOf}
    <p class="to-map">
        <a href="{writeState(definition as ListDefinition<unknown>, current, true)}#/map" onclick={showOnMap}>
            {t('list.showOnMap')}
        </a>
    </p>
{/if}
<ListScreen
    {title}
    {rows}
    {columns}
    {filters}
    {tabs}
    rowKey={(r: T) => rowKey(r)}
    csv={file}
    bind:chosen
    bind:search
    bind:tab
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
    .to-map {
        margin: 0;
        text-align: end;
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
