<!--
  @component
  The system map: every system as a box, an arrow from a system to each system one of its active components needs
  (tarol-components' Graph: layout, zoom, the arrows as a list). A box shows the lifecycle, the protection needs and the
  findings; it links to the system's detail; a retired system is dimmed.
-->
<script lang="ts">
    import { Graph } from '@clorat/tarol-components';
    import type { Translate } from '@clorat/tarol-design';
    import { count, type Finding } from './findings';
    import { systemMap, type MapEdge, type MapNode } from './graph';
    import type { Snapshot } from './landscape';

    interface Props {
        snapshot: Snapshot;
        findings: readonly Finding[];
        t: Translate;
    }
    const { snapshot, findings, t }: Props = $props();

    const map = $derived(systemMap(snapshot));
    const systems = $derived(new Map(snapshot.systems.map((x) => [x.id, x])));
    const short: Record<string, string> = { Normal: 'N', High: 'H', VeryHigh: 'VH' };
    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    const linkList = (e: MapEdge): string =>
        e.links.map((l) => `${l.source} → ${l.target} (${t(`enum.LinkKind.${l.kind}`)})`).join(', ');
    const worst = (id: string): string => {
        const c = count(findings.filter((f) => f.system === id));
        return c.error > 0 ? 'error' : c.warning > 0 ? 'warning' : c.info > 0 ? 'info' : 'none';
    };
</script>

<section aria-labelledby="map-title">
    <h1 id="map-title">{t('map.title')}</h1>
    <p class="hint">{t('map.hint')}</p>
    <Graph
        caption={t('map.title')}
        nodes={map.nodes}
        edges={map.edges}
        nodeKey={(n: MapNode) => n.id}
        label={(n: MapNode) => n.name}
        href={(n: MapNode) => `#/systems/${n.id}`}
        edgeLabel={linkList}
        weight={(e: MapEdge) => e.links.length}
        dimmed={(n: MapNode) => n.state === 'Retired'}
    >
        {#snippet node(n: MapNode)}
            {@const x = systems.get(n.id)}
            {@const f = findings.filter((v) => v.system === n.id).length}
            <strong class="name">{n.name}</strong>
            <span class="line">
                {t(`state.SoftwareSystem.${n.state}`)} · {t('map.components', { count: n.components })}
            </span>
            <span class="line">
                {#if x}
                    <span
                        class="cia"
                        title="{t('col.confidentiality')}: {need(x.confidentiality)}, {t('col.integrity')}: {need(
                            x.integrity,
                        )}, {t('col.availability')}: {need(x.availability)}"
                    >
                        <span class="need-{x.confidentiality}">C {short[x.confidentiality]}</span>
                        <span class="need-{x.integrity}">I {short[x.integrity]}</span>
                        <span class="need-{x.availability}">A {short[x.availability]}</span>
                    </span>
                {/if}
                {#if f > 0}
                    <span class="findings worst-{worst(n.id)}">
                        {t(f === 1 ? 'map.finding' : 'map.findings', { count: f })}
                    </span>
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
    .cia {
        display: inline-flex;
        gap: var(--t-space-2);
    }
    .need-High,
    .worst-warning {
        color: var(--t-color-warning);
    }
    .need-VeryHigh,
    .worst-error {
        color: var(--t-color-danger);
        font-weight: var(--t-weight-medium);
    }
</style>
