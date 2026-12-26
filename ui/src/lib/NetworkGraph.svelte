<!--
  @component
  The network topology as a graph (D-103, graph-views.md §2.2): one site at a time, in tiers from the outside in, each device
  a faceplate with its ports as pins. A prototype: the page *Topology* stays. The layout is networkgraph.ts's.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import {
        requests,
        type DevicesRow,
        type EquipmentListRow,
        type HostsRow,
        type SegmentsRow,
        type SitesRow,
        type SpacesRow,
        type TopologyLinksRow,
        type VpnsRow,
        type WanLinksRow,
    } from './api';
    import Incomplete from './Incomplete.svelte';
    import Canvas from './graph/Canvas.svelte';
    import EdgeList from './graph/EdgeList.svelte';
    import { networkTopology, sitesWithLinks } from './networkgraph';

    const { site = null }: { site?: string | null } = $props();
    const t = getMessages();
    const links = all<TopologyLinksRow>(() => requests.topologyLinks());
    const equipment = all<EquipmentListRow>(() => requests.equipmentList());
    const hosts = all<HostsRow>(() => requests.hosts());
    const devices = all<DevicesRow>(() => requests.devices());
    const segments = all<SegmentsRow>(() => requests.segments());
    const spaces = all<SpacesRow>(() => requests.spaces());
    const sites = all<SitesRow>(() => requests.sites());
    const wans = all<WanLinksRow>(() => requests.wanLinks());
    const vpns = all<VpnsRow>(() => requests.vpns());
    const lists = [links, equipment, hosts, devices, segments, spaces, sites, wans, vpns];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.ready));
    let asList = $state(false);
    let picked: string | null = $state(null);
    const input = $derived({
        links: links.items,
        equipment: equipment.items,
        hosts: hosts.items,
        devices: devices.items,
        segments: segments.items,
        spaces: spaces.items,
        sites: sites.items,
        wans: wans.items,
        vpns: vpns.items,
    });
    const choices = $derived(sitesWithLinks(input));
    // the site asked for, else the one with most links; `none` is the equipment in no space
    const current = $derived(site === null ? (choices[0]?.id ?? null) : site === 'none' ? null : site);
    const scene = $derived(networkTopology(input, current, t));
</script>

<article class="diagram">
    <header>
        <h1>{t('graph.net.title')}</h1>
        <span class="proto">{t('graph.prototype')}</span>
        <nav aria-label={t('graph.net.sites')}>
            {#each choices as c (c.id ?? 'none')}
                <a
                    href="#/diagrams/network/{c.id ?? 'none'}"
                    data-t-stay
                    aria-current={c.id === current ? 'page' : undefined}
                >
                    {c.id === null ? t('graph.net.noSite') : c.name}
                </a>
            {/each}
        </nav>
        <span class="gap"></span>
        <button type="button" aria-pressed={asList} onclick={() => (asList = !asList)}>{t('graph.asList')}</button>
    </header>
    <p class="lead">{t('graph.net.lead')}</p>
    <Incomplete {lists} />
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('graph.loading')}</p>
    {:else if choices.length === 0}
        <p>{t('graph.net.empty')}</p>
    {:else if asList}
        <EdgeList {scene} caption={t('graph.net.list')} />
    {:else}
        <div class="stage">
            <Canvas
                {scene}
                label={t('graph.net.canvas')}
                storageKey="atlas-graph-network-{current ?? 'none'}"
                bind:picked
            />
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
