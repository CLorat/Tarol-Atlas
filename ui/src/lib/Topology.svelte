<!--
  @component
  Topology (D-96): per site, each piece of network equipment with what it hangs off (its uplinks), its redundant partners and
  what hangs off it, port by port, with speed, mode and the VLANs carried. Worked out on this page: a site's equipment is
  where its space is, which a list can't follow. A diagram waits for a graph component (upstream suggestion 86).
-->
<script lang="ts">
    import { getMessages } from '@clorat/tarol-design';
    import { all } from '@clorat/tarol-svelte';
    import {
        requests,
        type DevicesRow,
        type EquipmentListRow,
        type HostsRow,
        type SegmentRoutingRow,
        type SegmentsRow,
        type SitesRow,
        type SpacesRow,
        type TopologyLinksRow,
        type WanLinksRow,
    } from './api';
    import Incomplete from './Incomplete.svelte';
    import { topology, type Port } from './topology';
    import { singlePoints, type Spof } from './spof';
    import { en as texts } from './tarol/messages';

    const t = getMessages();
    const links = all<TopologyLinksRow>(() => requests.topologyLinks());
    const equipment = all<EquipmentListRow>(() => requests.equipmentList());
    const hosts = all<HostsRow>(() => requests.hosts());
    const devices = all<DevicesRow>(() => requests.devices());
    const segments = all<SegmentsRow>(() => requests.segments());
    const spaces = all<SpacesRow>(() => requests.spaces());
    const sites = all<SitesRow>(() => requests.sites());
    // D-102: the WAN links and who routes each segment, for the single points of failure
    const wanLinks = all<WanLinksRow>(() => requests.wanLinks());
    const routing = all<SegmentRoutingRow>(() => requests.segmentRouting());
    const lists = [links, equipment, hosts, devices, segments, spaces, sites, wanLinks, routing];
    const spofs = $derived(
        singlePoints({
            wanLinks: wanLinks.items,
            segments: routing.items,
            equipment: equipment.items,
            sites: sites.items,
        }),
    );
    const failed = $derived(lists.find((l) => l.violation)?.violation);
    const ready = $derived(lists.every((l) => l.ready));
    const plan = $derived(
        topology({
            links: links.items,
            equipment: equipment.items,
            hosts: hosts.items,
            devices: devices.items,
            segments: segments.items,
            spaces: spaces.items,
            sites: sites.items,
        }),
    );
    const label = (key: string): string => (texts as Record<string, string>)[key] ?? key;
</script>

<article class="topology">
    <h1>{t('topology.title')}</h1>
    <p>{t('topology.lead')}</p>
    <Incomplete {lists} />
    {#if failed}
        <p role="alert">{t(failed.kind === 'invalid' ? 'error.generic' : failed.code)}</p>
    {:else if !ready}
        <p aria-busy="true">{t('topology.loading')}</p>
    {:else if plan.length === 0}
        {@render singles(spofs)}
        <p>{t('topology.empty')}</p>
    {:else}
        {@render singles(spofs)}
        {#each plan as site (site.site?.id ?? '')}
            {@const heading = `topology-${site.site?.id ?? 'none'}`}
            <section aria-labelledby={heading}>
                <h2 id={heading}>
                    {#if site.site}<a href="#/sites/{site.site.id}">{site.site.name}</a>{:else}{t(
                            'topology.noSite',
                        )}{/if}
                </h2>
                {#each site.nodes as node (node.id)}
                    <section class="node" aria-label={node.name}>
                        <h3>
                            <a href="#/equipment/{node.id}">{node.name}</a>
                            <span class="muted">{label(`enum.EquipmentKind.${node.kind}`)}</span>
                        </h3>
                        {@render ports('topology.uplinks', node.uplinks)}
                        {@render ports('topology.peers', node.peers)}
                        {@render ports('topology.connected', node.connected)}
                    </section>
                {/each}
            </section>
        {/each}
    {/if}
</article>

{#snippet singles(list: readonly Spof[])}
    <section aria-labelledby="topology-spof">
        <h2 id="topology-spof">{t('topology.spof')}</h2>
        {#if list.length === 0}
            <p>{t('topology.spofNone')}</p>
        {:else}
            <ul>
                {#each list as s (s.kind + (s.kind === 'routes-alone' ? s.device.id : s.site.id))}
                    <li>{@render single(s)}</li>
                {/each}
            </ul>
        {/if}
    </section>
{/snippet}

{#snippet single(s: Spof)}
    {#if s.kind === 'single-wan'}
        {t('spof.singleWan', { site: s.site.name, link: s.link })}
    {:else if s.kind === 'wan-one-device'}
        {t('spof.wanOneDevice', { site: s.site.name, device: s.device.name })}
    {:else}
        {t('spof.routesAlone', { device: s.device.name, segments: s.segments.join(', ') })}
    {/if}
{/snippet}

{#snippet ports(title: string, list: readonly Port[])}
    {#if list.length > 0}
        <table>
            <caption>{t(title)}</caption>
            <thead>
                <tr>
                    <th scope="col">{t('topology.port')}</th>
                    <th scope="col">{t('topology.other')}</th>
                    <th scope="col">{t('topology.speed')}</th>
                    <th scope="col">{t('topology.mode')}</th>
                    <th scope="col">{t('topology.vlans')}</th>
                    <th scope="col">{t('topology.link')}</th>
                </tr>
            </thead>
            <tbody>
                {#each list as p (p.linkId)}
                    <tr>
                        <td>{p.port ?? '—'}</td>
                        <td>
                            <a href={p.other.href}>{p.other.name}</a>
                            {#if p.otherPort}<span class="muted">{p.otherPort}</span>{/if}
                        </td>
                        <td>{p.speed ? label(`enum.LinkSpeed.${p.speed}`) : '—'}</td>
                        <td>{label(`enum.PortMode.${p.mode}`)}</td>
                        <td>{p.vlans.length > 0 ? p.vlans.join(', ') : '—'}</td>
                        <td>
                            <a href="#/network-links/{p.linkId}">{p.linkName}</a>
                            {#if p.redundant}<span class="muted">{t('topology.redundant')}</span>{/if}
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>
    {/if}
{/snippet}

<style>
    .topology {
        max-width: 72rem;
    }
    .node {
        margin-bottom: var(--t-space-4);
    }
    table {
        border-collapse: collapse;
        width: 100%;
        margin-bottom: var(--t-space-2);
        /* the same columns line up across the tables of a page */
        table-layout: fixed;
    }
    th:nth-child(1) {
        width: 7rem;
    }
    th:nth-child(2) {
        width: 15rem;
    }
    th:nth-child(3) {
        width: 7rem;
    }
    th:nth-child(4) {
        width: 11rem;
    }
    th:nth-child(6) {
        width: 11rem;
    }
    caption {
        text-align: left;
        font-weight: 600;
        padding: var(--t-space-1) 0;
    }
    th,
    td {
        text-align: left;
        vertical-align: top;
        padding: var(--t-space-1) var(--t-space-2);
        border-bottom: 1px solid var(--t-color-border);
    }
    .muted {
        margin-left: var(--t-space-1);
        color: var(--t-color-fg-muted);
    }
</style>
