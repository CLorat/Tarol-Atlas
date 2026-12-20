<!--
  @component
  The network plan (D-103, D-112): the zone matrix, the zones by trust as rows (from) and columns (to), each cell counting the
  required flows and those without a firewall rule; a cell opens its flows as a graph of the two zones, their segments and
  hosts with what runs on them. A prototype: the page *Network plan* stays. The matrix and the graph are plangraph.ts's; the
  flows and the rules' coverage are netplan.ts's, as on that page.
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
    import { cellKey, planGraph, zoneMatrix } from './plangraph';

    const { from = null, to = null }: { from?: string | null; to?: string | null } = $props();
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
    const matrix = $derived(zoneMatrix(input, t));
    const pair = $derived(from !== null && to !== null ? ([from, to] as const) : null);
    const cell = $derived(pair ? matrix.cells.get(cellKey(pair[0], pair[1])) : undefined);
    const zoneName = (id: string): string => matrix.zones.find((z) => z.id === id)?.name ?? id;
    const scene = $derived(pair ? planGraph(input, toggled, t, pair) : null);
    const href = (f: string, tz: string): string =>
        `#/diagrams/network-plan/${encodeURIComponent(f)}/${encodeURIComponent(tz)}`;
    function toggle(group: string): void {
        toggled = new Set(toggled.has(group) ? [...toggled].filter((g) => g !== group) : [...toggled, group]);
    }
</script>

<article class="diagram">
    <header>
        <h1>{t('graph.plan.title')}</h1>
        <span class="proto">{t('graph.prototype')}</span>
    </header>
    <p class="lead">{t('graph.plan.lead')}</p>
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('graph.loading')}</p>
    {:else if matrix.cells.size === 0}
        <p>{t('graph.plan.empty')}</p>
    {:else}
        <section aria-labelledby="plan-matrix" class="matrix-wrap">
            <h2 id="plan-matrix" class="sr">{t('graph.plan.matrix')}</h2>
            <table class="matrix" aria-labelledby="plan-matrix">
                <thead>
                    <tr>
                        <th scope="col" class="corner">{t('graph.plan.fromTo')}</th>
                        {#each matrix.zones as z (z.id)}
                            <th scope="col">
                                <span class="zone"><i style="background:{z.tone}"></i>{z.name}</span>
                                <span class="trust">{z.trust}</span>
                            </th>
                        {/each}
                    </tr>
                </thead>
                <tbody>
                    {#each matrix.zones as r (r.id)}
                        <tr>
                            <th scope="row">
                                <span class="zone"><i style="background:{r.tone}"></i>{r.name}</span>
                                <span class="trust">{r.trust}</span>
                            </th>
                            {#each matrix.zones as c (c.id)}
                                {@const x = matrix.cells.get(cellKey(r.id, c.id))}
                                <td class:diagonal={r.id === c.id}>
                                    {#if x}
                                        <a
                                            href={href(r.id, c.id)}
                                            class="cell"
                                            class:inside={x.inside}
                                            class:norule={x.norule > 0}
                                            class:covered={!x.inside && x.norule === 0}
                                            aria-current={x === cell ? 'true' : undefined}
                                            data-cell="{r.name}>{c.name}"
                                        >
                                            <b>
                                                {x.flows === 1
                                                    ? t('graph.plan.flow')
                                                    : t('graph.plan.flows', { count: x.flows })}
                                            </b>
                                            {#if x.higher}<span class="up" title={t('graph.plan.legend.higher')}>
                                                    ▲<span class="sr">{t('graph.plan.legend.higher')}</span>
                                                </span>{/if}
                                            <span class="what">
                                                {#if x.norule > 0}
                                                    {t('graph.plan.withoutRule', { count: x.norule })}
                                                {:else if x.inside}
                                                    {t('graph.plan.withinZone')}
                                                {:else}
                                                    {x.names.join(', ')}
                                                {/if}
                                            </span>
                                        </a>
                                    {/if}
                                </td>
                            {/each}
                        </tr>
                    {/each}
                </tbody>
            </table>
            <p class="key">
                <span><i class="covered"></i>{t('graph.plan.legend.covered')}</span>
                <span><i class="norule"></i>{t('graph.plan.legend.norule')}</span>
                <span><i class="inside"></i>{t('graph.plan.legend.inside')}</span>
                <span>▲ {t('graph.plan.legend.higher')}</span>
            </p>
        </section>
        {#if pair && scene}
            <section aria-labelledby="plan-cell" class="opened">
                <header>
                    <h2 id="plan-cell">{t('graph.plan.cell', { from: zoneName(pair[0]), to: zoneName(pair[1]) })}</h2>
                    {#if cell}
                        <span class="count">
                            {cell.flows === 1
                                ? t('graph.plan.flow')
                                : t('graph.plan.flows', { count: cell.flows })}{cell.norule > 0
                                ? ` · ${t('graph.plan.withoutRule', { count: cell.norule })}`
                                : ''}
                        </span>
                    {/if}
                    <span class="gap"></span>
                    <button type="button" aria-pressed={asList} onclick={() => (asList = !asList)}>
                        {t('graph.asList')}
                    </button>
                    <a href="#/diagrams/network-plan" class="close">{t('graph.plan.close')}</a>
                </header>
                {#if asList}
                    <EdgeList {scene} caption={t('graph.plan.list')} />
                {:else}
                    {#key `${pair[0]}>${pair[1]}`}
                        <div class="stage">
                            <Canvas
                                {scene}
                                label={t('graph.plan.cellCanvas', { from: zoneName(pair[0]), to: zoneName(pair[1]) })}
                                storageKey="atlas-graph-plan-{pair[0]}-{pair[1]}"
                                bind:picked
                                ontoggle={toggle}
                            />
                        </div>
                    {/key}
                {/if}
            </section>
        {:else}
            <p class="muted">{t('graph.plan.pick')}</p>
        {/if}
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
        height: 70vh;
    }
    .sr {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    .matrix-wrap {
        overflow-x: auto;
    }
    .matrix {
        border-collapse: separate;
        border-spacing: 6px;
    }
    .matrix th {
        text-align: left;
        font-weight: 600;
        vertical-align: bottom;
        padding: 2px 4px;
        white-space: nowrap;
    }
    .matrix th[scope='row'] {
        vertical-align: middle;
    }
    .corner {
        color: var(--t-color-fg-muted);
        font-weight: 400 !important;
    }
    .zone {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .zone i,
    .key i {
        display: inline-block;
        width: 12px;
        height: 12px;
        border-radius: 3px;
    }
    .trust {
        display: block;
        font-weight: 400;
        font-size: var(--t-text-xs);
        color: var(--t-color-fg-muted);
    }
    .matrix td {
        width: 9.5rem;
        height: 4.6rem;
        padding: 0;
        border: 1px solid var(--t-color-border);
        border-radius: 6px;
        vertical-align: top;
    }
    .matrix td.diagonal {
        background: #f1f5f9;
    }
    .cell {
        position: relative;
        display: block;
        height: 100%;
        box-sizing: border-box;
        padding: 6px 8px;
        border-radius: 6px;
        border: 1px solid transparent;
        color: inherit;
        text-decoration: none;
        font-size: var(--t-text-sm);
    }
    .cell b {
        display: block;
    }
    .cell .what {
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        color: var(--t-color-fg-muted);
    }
    .cell.covered,
    .key i.covered {
        background: #f0fdf4;
        border-color: #86efac;
    }
    .cell.norule,
    .key i.norule {
        background: #fef2f2;
        border-color: #fca5a5;
    }
    .cell.norule .what {
        color: #b91c1c;
    }
    .cell.inside,
    .key i.inside {
        background: #f1f5f9;
        border-color: #cbd5e1;
    }
    .cell:hover {
        filter: brightness(0.97);
    }
    .cell[aria-current='true'] {
        outline: 3px solid var(--t-color-accent);
        outline-offset: 1px;
    }
    .up {
        position: absolute;
        top: 4px;
        right: 6px;
        font-size: 11px;
        color: #64748b;
    }
    .key {
        display: flex;
        flex-wrap: wrap;
        gap: 18px;
        color: var(--t-color-fg-muted);
        font-size: var(--t-text-sm);
    }
    .key span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .key i {
        border: 1px solid;
    }
    .opened header {
        margin-top: 8px;
    }
    .opened h2 {
        margin: 0;
        font-size: var(--t-text-lg, 1.2rem);
    }
    .count {
        color: var(--t-color-fg-muted);
    }
    .muted {
        color: var(--t-color-fg-muted);
    }
</style>
