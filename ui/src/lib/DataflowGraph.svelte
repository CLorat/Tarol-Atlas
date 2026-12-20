<!--
  @component
  Application and data flow as graphs (D-103, graph-views.md §2.3), two tabs of one view: the applications in their technical
  systems' frames, and one lane per data category. A prototype: the lists Interfaces and Data categories stay. The layouts are
  dataflowgraph.ts's.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import {
        requests,
        type ApplicationsRow,
        type DataCategoriesRow,
        type DataStoresRow,
        type DevicesRow,
        type InterfacesRow,
        type TechnicalSystemsRow,
    } from './api';
    import Canvas from './graph/Canvas.svelte';
    import EdgeList from './graph/EdgeList.svelte';
    import { categoryLanes, systemsView } from './dataflowgraph';

    const { tab = 'systems' }: { tab?: 'systems' | 'categories' } = $props();
    const t = getMessages();
    const interfaces = query<Page<InterfacesRow>>(() => requests.interfaces({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const stores = query<Page<DataStoresRow>>(() => requests.dataStores({ limit: 200 }));
    const devices = query<Page<DevicesRow>>(() => requests.devices({ limit: 200 }));
    const categories = query<Page<DataCategoriesRow>>(() => requests.dataCategories({ limit: 200 }));
    const systems = query<Page<TechnicalSystemsRow>>(() => requests.technicalSystems({ limit: 200 }));
    const lists = [interfaces, applications, stores, devices, categories, systems];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.value !== undefined));
    let asList = $state(false);
    let picked: string | null = $state(null);
    const input = $derived({
        interfaces: interfaces.value?.items ?? [],
        applications: applications.value?.items ?? [],
        stores: stores.value?.items ?? [],
        devices: devices.value?.items ?? [],
        categories: categories.value?.items ?? [],
        systems: systems.value?.items ?? [],
    });
    const scene = $derived(tab === 'categories' ? categoryLanes(input, t) : systemsView(input, t));
</script>

<article class="diagram">
    <header>
        <h1>{t('graph.data.title')}</h1>
        <span class="proto">{t('graph.prototype')}</span>
        <nav aria-label={t('graph.data.tabs')}>
            <a href="#/diagrams/data" aria-current={tab === 'systems' ? 'page' : undefined}>
                {t('graph.data.tabSystems')}
            </a>
            <a href="#/diagrams/data/categories" aria-current={tab === 'categories' ? 'page' : undefined}>
                {t('graph.data.tabCategories')}
            </a>
        </nav>
        <span class="gap"></span>
        <button type="button" aria-pressed={asList} onclick={() => (asList = !asList)}>{t('graph.asList')}</button>
    </header>
    <p class="lead">{t(tab === 'categories' ? 'graph.data.leadCategories' : 'graph.data.leadSystems')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('graph.loading')}</p>
    {:else if scene.edges.length === 0}
        <p>{t('graph.data.empty')}</p>
    {:else if asList}
        <EdgeList {scene} caption={t('graph.data.list')} />
    {:else}
        <div class="stage">
            {#key tab}
                <Canvas
                    {scene}
                    label={t(tab === 'categories' ? 'graph.data.canvasCategories' : 'graph.data.canvasSystems')}
                    storageKey="atlas-graph-data-{tab}"
                    bind:picked
                />
            {/key}
        </div>
    {/if}
</article>

<style>
    header {
        display: flex;
        align-items: baseline;
        gap: 12px;
        flex-wrap: wrap;
    }
    h1 {
        margin: 0;
    }
    .proto {
        font-size: var(--t-text-xs);
        background: #fef3c7;
        color: #78350f;
        border-radius: 9px;
        padding: 1px 8px;
    }
    nav {
        display: flex;
        gap: 6px;
    }
    nav a {
        border: 1px solid var(--t-color-border-strong, #7b8291);
        border-radius: 12px;
        padding: 1px 10px;
        text-decoration: none;
        color: var(--t-color-fg);
    }
    nav a[aria-current='page'] {
        background: #eff6ff;
        border-color: var(--t-color-accent);
        color: var(--t-color-accent);
    }
    .gap {
        flex: 1;
    }
    header button {
        font: inherit;
        border: 1px solid var(--t-color-border-strong, #7b8291);
        background: var(--t-color-bg);
        border-radius: 4px;
        padding: 2px 10px;
        cursor: pointer;
    }
    header button[aria-pressed='true'] {
        background: #eff6ff;
        border-color: var(--t-color-accent);
    }
    .lead {
        margin: 4px 0 8px;
        color: var(--t-color-fg-muted);
    }
    .stage {
        height: calc(100vh - 170px);
    }
</style>
