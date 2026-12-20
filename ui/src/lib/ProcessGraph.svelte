<!--
  @component
  The process landscape as a graph (D-103, graph-views.md §2.1): option A, swimlanes with the flows as pins, or with an id
  option C, that process in focus. A prototype: the existing page *Process landscape* stays. The lists are read whole (200
  each, far more than a landscape holds); the layout is processgraph.ts's.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import {
        requests,
        type ApplicationsRow,
        type BusinessAreasRow,
        type BusinessDomainsRow,
        type BusinessProcessesRow,
        type DataCategoriesRow,
        type InterestedPartiesRow,
        type ProcessFlowsRow,
        type VendorsRow,
    } from './api';
    import Canvas from './graph/Canvas.svelte';
    import EdgeList from './graph/EdgeList.svelte';
    import { processFocus, processLandscape } from './processgraph';

    const { focus = null }: { focus?: string | null } = $props();
    const t = getMessages();
    const processes = query<Page<BusinessProcessesRow>>(() => requests.businessProcesses({ limit: 200 }));
    const flows = query<Page<ProcessFlowsRow>>(() => requests.processFlows({ limit: 200 }));
    const domains = query<Page<BusinessDomainsRow>>(() => requests.businessDomains({ limit: 200 }));
    const areas = query<Page<BusinessAreasRow>>(() => requests.businessAreas({ limit: 200 }));
    const parties = query<Page<InterestedPartiesRow>>(() => requests.interestedParties({ limit: 200 }));
    const vendors = query<Page<VendorsRow>>(() => requests.vendors({ limit: 200 }));
    const categories = query<Page<DataCategoriesRow>>(() => requests.dataCategories({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const lists = [processes, flows, domains, areas, parties, vendors, categories, applications];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.value !== undefined));
    let collapsed: ReadonlySet<string> = $state(new Set());
    let asList = $state(false);
    let picked: string | null = $state(null);
    const input = $derived({
        processes: processes.value?.items ?? [],
        flows: flows.value?.items ?? [],
        domains: domains.value?.items ?? [],
        areas: areas.value?.items ?? [],
        parties: parties.value?.items ?? [],
        vendors: vendors.value?.items ?? [],
        categories: categories.value?.items ?? [],
        applications: applications.value?.items ?? [],
    });
    const scene = $derived(focus ? processFocus(input, focus, t) : processLandscape(input, collapsed, t));
    const focusName = $derived(focus ? (input.processes.find((p) => p.id === focus)?.name ?? '') : '');
    function toggle(group: string): void {
        collapsed = new Set(collapsed.has(group) ? [...collapsed].filter((g) => g !== group) : [...collapsed, group]);
    }
</script>

<article class="diagram">
    <header>
        <h1>{focus ? t('graph.process.focusTitle', { name: focusName }) : t('graph.process.title')}</h1>
        <span class="proto">{t('graph.prototype')}</span>
        {#if focus}<a href="#/diagrams/processes">{t('graph.process.back')}</a>{/if}
        <span class="gap"></span>
        <button type="button" aria-pressed={asList} onclick={() => (asList = !asList)}>{t('graph.asList')}</button>
    </header>
    <p class="lead">{t(focus ? 'graph.process.focusLead' : 'graph.process.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('graph.loading')}</p>
    {:else if !scene}
        <p>{t('graph.process.unknown')}</p>
    {:else if asList}
        <EdgeList {scene} caption={t('graph.process.list')} />
    {:else}
        <div class="stage">
            <Canvas
                {scene}
                label={t(focus ? 'graph.process.focusCanvas' : 'graph.process.canvas')}
                storageKey={focus ? `atlas-graph-process-${focus}` : 'atlas-graph-processes'}
                bind:picked
                ontoggle={toggle}
            />
        </div>
    {/if}
</article>

<style>
    header {
        display: flex;
        align-items: baseline;
        gap: 12px;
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
