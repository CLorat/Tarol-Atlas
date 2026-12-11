<!--
  @component
  The system map: every system as a box, an arrow from a system to each system one of its active components needs
  (tarol-components' Graph: layout, zoom, the arrows as a list). A box shows the lifecycle and the protection needs; it links to the system's detail; a retired system is dimmed.
  Opened from a list's "Show on map" (`?list=…&show=map`), it dims every system no row of that list stands on.
-->
<script lang="ts">
    import { getScreenContext, Graph } from '@clorat/tarol-components';
    import { Button } from '@clorat/tarol-design';
    import { untrack } from 'svelte';
    import CiaChips from './CiaChips.svelte';
    import type { Translate } from '@clorat/tarol-design';
    import { systemMap, type MapEdge, type MapNode } from './graph';
    import type { Snapshot } from './landscape';
    import type { ListDefinition, Lists } from './lists';
    import { keptRows, readState, shownList } from './url-state';

    interface Props {
        snapshot: Snapshot;
        t: Translate;
        /** The lists, for a list's "Show on map". */
        lists: Lists;
    }
    const { snapshot, t, lists }: Props = $props();
    const ctx = getScreenContext();

    // the list whose rows the map highlights, read once from the URL; "Show all" forgets it
    const shownKey = shownList(location.search);
    let from = $state<ListDefinition<unknown> | undefined>(
        untrack(() =>
            Object.values(lists as unknown as Record<string, ListDefinition<unknown>>).find(
                (l) => l.key === shownKey && l.systemsOf,
            ),
        ),
    );
    const lit = $derived.by(() => {
        if (!from?.systemsOf) return undefined;
        const tabs = ctx.app.screens.flatMap((s) => s.reads).find((r) => r.request === from?.read)?.tabs ?? [];
        const kept = keptRows(from, from.rows(snapshot), readState(location.search, from), tabs);
        return new Set(kept.flatMap((r) => from?.systemsOf?.(r) ?? []));
    });
    function showAll(): void {
        from = undefined;
        // the list keeps its state; only the map's request goes
        const p = new URLSearchParams(location.search);
        p.delete('show');
        const query = p.size === 0 ? '' : `?${p.toString()}`;
        history.replaceState(history.state, '', `${location.pathname}${query}${location.hash}`);
    }

    const map = $derived(systemMap(snapshot));
    const systems = $derived(new Map(snapshot.systems.map((x) => [x.id, x])));
    const linkList = (e: MapEdge): string =>
        e.links.map((l) => `${l.source} → ${l.target} (${t(`enum.LinkKind.${l.kind}`)})`).join(', ');
</script>

<section aria-labelledby="map-title">
    <h1 id="map-title">{t('map.title')}</h1>
    <p class="hint">{t('map.hint')}</p>
    {#if from && lit}
        <p class="highlight" role="status">
            {t('map.highlighted', { list: from.title, count: lit.size, total: snapshot.systems.length })}
            <a href="#/{from.key}">{t('map.backToList')}</a>
            <Button variant="ghost" onclick={showAll}>{t('map.showAll')}</Button>
        </p>
    {/if}
    <Graph
        caption={t('map.title')}
        nodes={map.nodes}
        edges={map.edges}
        nodeKey={(n: MapNode) => n.id}
        label={(n: MapNode) => n.name}
        href={(n: MapNode) => `#/systems/${n.id}`}
        edgeLabel={linkList}
        weight={(e: MapEdge) => e.links.length}
        dimmed={(n: MapNode) => (lit ? !lit.has(n.id) : n.state === 'Retired')}
    >
        {#snippet node(n: MapNode)}
            {@const x = systems.get(n.id)}
            <strong class="name">{n.name}</strong>
            <span class="line">
                {t(`state.SoftwareSystem.${n.state}`)} · {t('map.components', { count: n.components })}
            </span>
            <span class="line">
                {#if x}
                    <CiaChips
                        confidentiality={x.confidentiality}
                        integrity={x.integrity}
                        availability={x.availability}
                        {t}
                    />
                {/if}
            </span>
        {/snippet}
    </Graph>
</section>

<style>
    h1 {
        margin: 0;
        font-size: var(--t-text-xl);
    }
    .hint {
        color: var(--t-color-fg-muted);
    }
    .highlight {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--t-space-3);
    }
    .name {
        display: block;
        font-weight: var(--t-weight-medium);
    }
    .line {
        display: flex;
        justify-content: space-between;
        gap: var(--t-space-2);
        color: var(--t-color-fg-muted);
        font-size: var(--t-text-sm);
    }
</style>
