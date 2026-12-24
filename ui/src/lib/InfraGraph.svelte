<!--
  @component
  Infrastructure dependency as a graph (D-103, graph-views.md §2.4): top-down layers from the technical systems to the power
  supply. A prototype: the hosts', equipment's and protection pages stay. The layout is infragraph.ts's.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import {
        requests,
        type ApplicationsRow,
        type ClusterMembersRow,
        type DataStoresRow,
        type EquipmentListRow,
        type HostsRow,
        type TechnicalSystemsRow,
    } from './api';
    import Incomplete from './Incomplete.svelte';
    import Canvas from './graph/Canvas.svelte';
    import EdgeList from './graph/EdgeList.svelte';
    import { infraLayers } from './infragraph';

    const t = getMessages();
    const systems = all<TechnicalSystemsRow>(() => requests.technicalSystems());
    const applications = all<ApplicationsRow>(() => requests.applications());
    const stores = all<DataStoresRow>(() => requests.dataStores());
    const hosts = all<HostsRow>(() => requests.hosts());
    const members = all<ClusterMembersRow>(() => requests.clusterMembers());
    const equipment = all<EquipmentListRow>(() => requests.equipmentList());
    const lists = [systems, applications, stores, hosts, members, equipment];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.ready));
    let asList = $state(false);
    let picked: string | null = $state(null);
    let toggled: ReadonlySet<string> = $state(new Set());
    const input = $derived({
        systems: systems.items,
        applications: applications.items,
        stores: stores.items,
        hosts: hosts.items,
        members: members.items,
        equipment: equipment.items,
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
    <Incomplete {lists} />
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
