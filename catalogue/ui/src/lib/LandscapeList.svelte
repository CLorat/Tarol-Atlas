<!--
  @component
  A list of the landscape: tarol-components' ListScreen over rows in memory (a chip per filter, each taking several values,
  the query bar in place of the search, sortable headers, "n of m", CSV of the rows shown, the model's tabs of the list it
  stands for), with the catalogue's cells: a link to the detail page and a status mark. What a person chooses is in the
  URL (url-state.ts) and can be saved as a named view in this browser (SavedViews), and a list of systems or components
  offers "Show on map".
-->
<script lang="ts" generics="T">
    import type { Snippet } from 'svelte';
    import {
        filterChoices,
        listRows,
        formatQuery,
        getScreenContext,
        ListQuery,
        ListScreen,
        type ChosenValue,
        type Column,
        type SortDirection,
    } from '@clorat/tarol-components';
    import { getMessages } from '@clorat/tarol-design';
    import { untrack } from 'svelte';
    import type { Snapshot } from './landscape';
    import type { ListDefinition } from './lists';
    import RowFix from './RowFix.svelte';
    import SavedViews from './SavedViews.svelte';
    import TeamCard from './TeamCard.svelte';
    import ImpactLink from './impact/ImpactLink.svelte';
    import { pinnedNotes } from './notes';
    import type { TableColumn } from './table';

    // the notes column's key; no list has a column of that name
    const noteKey = 'pinnedNote';
    import { readState, writeState, type ListState } from './url-state';

    interface Props {
        /** The list: title, rows over the snapshot, columns, filters, the column sorted first and the model's list. */
        definition: ListDefinition<T>;
        snapshot: Snapshot;
        /** The CSV file's name without extension. */
        file: string;
        /** Shown above the list with the rows it shows (its filters, search and tab applied): the roadmap's timeline. */
        above?: Snippet<[readonly T[]]> | undefined;
    }

    const { definition, snapshot, file, above }: Props = $props();
    const ctx = getScreenContext();
    const t = getMessages();
    const { title, sort: initialSort, rowKey } = $derived(definition);
    // every filter takes several values (ADR-005 §4 item 1): OR within a filter, AND across
    const filters = $derived(definition.filters.map((f) => ({ ...f, multiple: true })));
    const tabs = $derived(
        ctx.app.screens.flatMap((s) => s.reads).find((r) => r.request === definition.read)?.tabs ?? [],
    );
    const rows = $derived(definition.rows(snapshot));
    // the notes pinned to a row's item (D-47): the last column, a pin on screen, the texts in the CSV
    const notes = $derived(pinnedNotes(snapshot));
    const noteText = (row: T): string => (notes.get(rowKey(row)) ?? []).map((n) => n.text).join(' · ');
    const columns = $derived.by((): TableColumn<T>[] =>
        rows.some((r) => notes.has(rowKey(r)))
            ? [...definition.columns, { key: noteKey, header: t('notes.column'), text: noteText, sortBy: noteText }]
            : [...definition.columns],
    );
    // the query bar's filters: their values are the rows' (by their text), as the chips offer them
    const queryFilters = $derived(filters.map((f) => ({ ...f, choices: filterChoices(rows, f) })));
    // an example of a filter term in the placeholder: the first filter with its first value (`system:erp`)
    const example = $derived.by(() => {
        const f = queryFilters.find((x) => x.choices.length > 0);
        return f ? formatQuery([f], { [f.key]: [f.choices[0]?.value ?? ''] }, '') : 'name:value';
    });

    // the state the URL holds for this list (the defaults for another list's or none); a page is made per list
    const start = untrack(() => readState(location.search, definition));
    let chosen = $state<Readonly<Record<string, ChosenValue>>>(start.chosen);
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
        const query = writeState(definition, current);
        if (query !== location.search)
            history.replaceState(history.state, '', `${location.pathname}${query}${location.hash}`);
    });

    // a saved view (M6): its state replaces the list's, the URL follows
    function apply(query: string): void {
        const s = readState(query, definition);
        chosen = s.chosen;
        search = s.search;
        tab = s.tab;
        sort = s.sort;
        direction = s.direction;
    }

    // the map highlights the systems of the rows shown (LandscapeMap reads `show=map`)
    function showOnMap(e: MouseEvent): void {
        e.preventDefault();
        const query = writeState(definition, current, true);
        history.replaceState(history.state, '', `${location.pathname}${query}${location.hash}`);
        location.hash = '#/map';
    }
</script>

<div class="list-tools">
    <SavedViews list={definition.key} query={writeState(definition, current)} onapply={apply} />
    {#if definition.startsOf}
        <span class="to-impact"><ImpactLink query={writeState(definition, current, 'impact')} /></span>
    {/if}
    {#if definition.systemsOf}
        <a class="to-map" href="{writeState(definition, current, true)}#/map" onclick={showOnMap}>
            {t('list.showOnMap')}
        </a>
    {/if}
</div>
{#if above}{@render above(listRows(rows, columns, filters, current, tabs))}{/if}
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
    {query}
>
    {#snippet cell(row: T, column: Column)}
        {#if column.key === noteKey}
            {@const text = noteText(row)}
            {#if text}<span class="pin" role="img" aria-label={t('notes.pinned', { text })} title={text}>📌</span>{/if}
        {:else}
            {@const c = byKey.get(column.key)}
            {@const fix = definition.fix?.column === column.key ? definition.fix.of(row) : undefined}
            {#if fix}
                <RowFix fix={fix.fix} label={fix.label} item={fix.item} />
            {:else if c}
                {@const tone = c.tone?.(row)}
                {#if tone}<span class="tone tone-{tone}" aria-hidden="true"></span>{/if}
                {@const href = c.href?.(row)}
                {@const team = c.team?.(row)}
                {#if team}
                    <TeamCard {team} {snapshot} {t} fallback={c.text(row)} />
                {:else if href}
                    <a class:wrap={c.wrap} {href}>{c.text(row)}</a>
                {:else}
                    <span class:wrap={c.wrap}>{c.text(row)}</span>
                {/if}
            {/if}
        {/if}
    {/snippet}
</ListScreen>

{#snippet query()}
    <ListQuery filters={queryFilters} bind:chosen bind:search placeholder={t('list.queryPlaceholder', { example })} />
{/snippet}

<style>
    .list-tools {
        display: flex;
        flex-wrap: wrap;
        align-items: end;
        justify-content: space-between;
        gap: var(--t-space-3);
    }
    .to-impact {
        margin-inline-start: auto;
    }
    .to-impact + .to-map {
        margin-inline-start: 0;
    }
    .to-map {
        margin-inline-start: auto;
    }
    .wrap {
        white-space: normal;
    }
    .pin {
        margin-inline-end: var(--t-space-1);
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
