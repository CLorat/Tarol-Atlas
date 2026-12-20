<!--
  @component
  Infrastructure dependency as a graph (D-103, graph-views.md §2.4): top-down layers from the technical systems to the power
  supply. A prototype: the hosts', equipment's and protection pages stay. The layout is infragraph.ts's.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import {
        requests,
        type ApplicationsRow,
        type ClusterMembersRow,
        type DataStoresRow,
        type EquipmentListRow,
        type HostsRow,
        type TechnicalSystemsRow,
    } from './api';
    import Canvas from './graph/Canvas.svelte';
    import EdgeList from './graph/EdgeList.svelte';
    import { infraLayers } from './infragraph';

    const t = getMessages();
    const systems = query<Page<TechnicalSystemsRow>>(() => requests.technicalSystems({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const stores = query<Page<DataStoresRow>>(() => requests.dataStores({ limit: 200 }));
    const hosts = query<Page<HostsRow>>(() => requests.hosts({ limit: 200 }));
    const members = query<Page<ClusterMembersRow>>(() => requests.clusterMembers({ limit: 200 }));
    const equipment = query<Page<EquipmentListRow>>(() => requests.equipmentList({ limit: 200 }));
    const lists = [systems, applications, stores, hosts, members, equipment];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.value !== undefined));
    let asList = $state(false);
    let picked: string | null = $state(null);
    let toggled: ReadonlySet<string> = $state(new Set());
    const input = $derived({
        systems: systems.value?.items ?? [],
        applications: applications.value?.items ?? [],
        stores: stores.value?.items ?? [],
        hosts: hosts.value?.items ?? [],
        members: members.value?.items ?? [],
        equipment: equipment.value?.items ?? [],
    });
    const scene = $derived(infraLayers(input, toggled, t));
    function toggle(group: string): void {
        toggled = new Set(toggled.has(group) ? [...toggled].filter((g) => g !== group) : [...toggled, group]);
    }
</script>

<article class="diagram">
    <header>
        <h1>{t('graph.infra.title')}</h1>
        <span class="proto">{t('graph.prototype')}</span>
        <span class="gap"></span>
        <button type="button" aria-pressed={asList} onclick={() => (asList = !asList)}>{t('graph.asList')}</button>
    </header>
    <p class="lead">{t('graph.infra.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('graph.loading')}</p>
    {:else if scene.edges.length === 0}
        <p>{t('graph.infra.empty')}</p>
    {:else if asList}
        <EdgeList {scene} caption={t('graph.infra.list')} />
    {:else}
        <div class="stage">
            <Canvas
                {scene}
                label={t('graph.infra.canvas')}
                storageKey="atlas-graph-infra"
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
