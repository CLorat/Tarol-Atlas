<!--
  @component
  The network topology as a graph (D-103, graph-views.md §2.2): one site at a time, in tiers from the outside in, each device
  a faceplate with its ports as pins. A prototype: the page *Topology* stays. The layout is networkgraph.ts's.
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { query } from '@clorat/tarol-svelte';
    import type { Page } from '@clorat/tarol-client';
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
    import Canvas from './graph/Canvas.svelte';
    import EdgeList from './graph/EdgeList.svelte';
    import { networkTopology, sitesWithLinks } from './networkgraph';

    const { site = null }: { site?: string | null } = $props();
    const t = getMessages();
    const links = query<Page<TopologyLinksRow>>(() => requests.topologyLinks({ limit: 200 }));
    const equipment = query<Page<EquipmentListRow>>(() => requests.equipmentList({ limit: 200 }));
    const hosts = query<Page<HostsRow>>(() => requests.hosts({ limit: 200 }));
    const devices = query<Page<DevicesRow>>(() => requests.devices({ limit: 200 }));
    const segments = query<Page<SegmentsRow>>(() => requests.segments({ limit: 200 }));
    const spaces = query<Page<SpacesRow>>(() => requests.spaces({ limit: 200 }));
    const sites = query<Page<SitesRow>>(() => requests.sites({ limit: 200 }));
    const wans = query<Page<WanLinksRow>>(() => requests.wanLinks({ limit: 200 }));
    const vpns = query<Page<VpnsRow>>(() => requests.vpns({ limit: 200 }));
    const lists = [links, equipment, hosts, devices, segments, spaces, sites, wans, vpns];
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.value !== undefined));
    let asList = $state(false);
    let picked: string | null = $state(null);
    const input = $derived({
        links: links.value?.items ?? [],
        equipment: equipment.value?.items ?? [],
        hosts: hosts.value?.items ?? [],
        devices: devices.value?.items ?? [],
        segments: segments.value?.items ?? [],
        spaces: spaces.value?.items ?? [],
        sites: sites.value?.items ?? [],
        wans: wans.value?.items ?? [],
        vpns: vpns.value?.items ?? [],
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
                <a href="#/diagrams/network/{c.id ?? 'none'}" aria-current={c.id === current ? 'page' : undefined}>
                    {c.id === null ? t('graph.net.noSite') : c.name}
                </a>
            {/each}
        </nav>
        <span class="gap"></span>
        <button type="button" aria-pressed={asList} onclick={() => (asList = !asList)}>{t('graph.asList')}</button>
    </header>
    <p class="lead">{t('graph.net.lead')}</p>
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
