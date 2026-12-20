<!--
  @component
  The network plan as a graph (D-103, graph-views.md §2.5): the zones by trust, their segments, hosts with what runs on them,
  and the required flows with their firewall rules. A prototype: the page *Network plan* (the matrix and the flows) stays.
  The layout is plangraph.ts's; the flows and the rules' coverage are netplan.ts's, as on that page.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
    import {
        requests,
        type ApplicationsRow,
        type DataStoresRow,
        type DevicesRow,
        type EquipmentListRow,
        type InterfacesRow,
        type NetworkZonesRow,
        type RuleCoverageRow,
        type SegmentDevicesRow,
        type SegmentHostsRow,
        type SegmentsRow,
        type TechnicalSystemsRow,
    } from './api';
    import Canvas from './graph/Canvas.svelte';
    import EdgeList from './graph/EdgeList.svelte';
    import { planGraph } from './plangraph';

    const t = getMessages();
    const interfaces = query<Page<InterfacesRow>>(() => requests.interfaces({ limit: 200 }));
    const applications = query<Page<ApplicationsRow>>(() => requests.applications({ limit: 200 }));
    const dataStores = query<Page<DataStoresRow>>(() => requests.dataStores({ limit: 200 }));
    const devices = query<Page<SegmentDevicesRow>>(() => requests.segmentDevices({ limit: 200 }));
    const hosts = query<Page<SegmentHostsRow>>(() => requests.segmentHosts({ limit: 200 }));
    const segments = query<Page<SegmentsRow>>(() => requests.segments({ limit: 200 }));
    const zones = query<Page<NetworkZonesRow>>(() => requests.networkZones({ limit: 200 }));
    const rules = query<Page<RuleCoverageRow>>(() => requests.ruleCoverage({ limit: 200 }));
    const equipment = query<Page<EquipmentListRow>>(() => requests.equipmentList({ limit: 200 }));
    const systems = query<Page<TechnicalSystemsRow>>(() => requests.technicalSystems({ limit: 200 }));
    const deviceRows = query<Page<DevicesRow>>(() => requests.devices({ limit: 200 }));
    const lists = [
        interfaces,
        applications,
        dataStores,
        devices,
        hosts,
        segments,
        zones,
        rules,
        equipment,
        systems,
        deviceRows,
    ];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.value !== undefined));
    let asList = $state(false);
    let picked: string | null = $state(null);
    let toggled: ReadonlySet<string> = $state(new Set());
    const input = $derived({
        interfaces: interfaces.value?.items ?? [],
        applications: applications.value?.items ?? [],
        dataStores: dataStores.value?.items ?? [],
        devices: devices.value?.items ?? [],
        hosts: hosts.value?.items ?? [],
        segments: segments.value?.items ?? [],
        zones: zones.value?.items ?? [],
        rules: rules.value?.items ?? [],
        equipment: equipment.value?.items ?? [],
        systems: systems.value?.items ?? [],
        deviceSystems: deviceRows.value?.items ?? [],
    });
    const scene = $derived(planGraph(input, toggled, t));
    function toggle(group: string): void {
        toggled = new Set(toggled.has(group) ? [...toggled].filter((g) => g !== group) : [...toggled, group]);
    }
</script>

<article class="diagram">
    <header>
        <h1>{t('graph.plan.title')}</h1>
        <span class="proto">{t('graph.prototype')}</span>
        <span class="gap"></span>
        <button type="button" aria-pressed={asList} onclick={() => (asList = !asList)}>{t('graph.asList')}</button>
    </header>
    <p class="lead">{t('graph.plan.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('graph.loading')}</p>
    {:else if scene.edges.length === 0}
        <p>{t('graph.plan.empty')}</p>
    {:else if asList}
        <EdgeList {scene} caption={t('graph.plan.list')} />
    {:else}
        <div class="stage">
            <Canvas
                {scene}
                label={t('graph.plan.canvas')}
                storageKey="atlas-graph-plan"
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
