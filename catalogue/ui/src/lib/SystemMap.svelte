<!--
  @component
  The system map: every system as a box, an arrow from a system to each system one of its active components needs
  (graph.ts lays them out in layers). A box shows the lifecycle, the protection needs and the findings; it links to the
  system's detail. The arrows are repeated as a list for screen readers and for copying.
-->
<script lang="ts">
    import type { Translate } from '@clorat/tarol-design';
    import { count, type Finding } from './findings';
    import { systemMap } from './graph';
    import type { Snapshot } from './landscape';

    interface Props {
        snapshot: Snapshot;
        findings: readonly Finding[];
        t: Translate;
    }
    const { snapshot, findings, t }: Props = $props();

    const w = 210;
    const h = 84;
    const gapX = 110;
    const gapY = 36;
    const pad = 24;

    const map = $derived(systemMap(snapshot));
    const systems = $derived(new Map(snapshot.systems.map((x) => [x.id, x])));
    const place = $derived.by(() => {
        const inLayer = (l: number): number => map.nodes.filter((n) => n.layer === l).length;
        return new Map(
            map.nodes.map((n) => {
                const offset = ((map.rows - inLayer(n.layer)) * (h + gapY)) / 2;
                return [n.id, { x: pad + n.layer * (w + gapX), y: pad + offset + n.row * (h + gapY) }];
            }),
        );
    });
    const width = $derived(pad * 2 + map.layers * w + Math.max(0, map.layers - 1) * gapX);
    const height = $derived(pad * 2 + map.rows * h + Math.max(0, map.rows - 1) * gapY);

    // an edge from the right of the source to the left of the target; one that goes back (a cycle) bends below
    const path = (source: string, target: string): string => {
        const a = place.get(source);
        const b = place.get(target);
        if (!a || !b) return '';
        if (b.x > a.x) {
            const x1 = a.x + w;
            const y1 = a.y + h / 2;
            const x2 = b.x - 6;
            const y2 = b.y + h / 2;
            const mid = (x1 + x2) / 2;
            return `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
        }
        const x1 = a.x + w / 2;
        const y1 = a.y + h;
        const x2 = b.x + w / 2;
        const y2 = b.y + h + 6;
        const low = Math.max(y1, y2) + gapY;
        return `M ${x1} ${y1} C ${x1} ${low}, ${x2} ${low}, ${x2} ${y2}`;
    };
    const short: Record<string, string> = { Normal: 'N', High: 'H', VeryHigh: 'VH' };
    const need = (n: string): string => t(`enum.ProtectionNeed.${n}`);
    const linkList = (links: readonly { source: string; target: string; kind: string }[]): string =>
        links.map((l) => `${l.source} → ${l.target} (${t(`enum.LinkKind.${l.kind}`)})`).join(', ');
    const worst = (id: string): string => {
        const c = count(findings.filter((f) => f.system === id));
        return c.error > 0 ? 'error' : c.warning > 0 ? 'warning' : c.info > 0 ? 'info' : 'none';
    };
</script>

<section aria-labelledby="map-title">
    <h1 id="map-title">{t('map.title')}</h1>
    <p class="hint">{t('map.hint')}</p>
    <div class="canvas">
        <svg viewBox="0 0 {width} {height}" {width} {height} role="group" aria-label={t('map.title')}>
            <defs>
                <marker
                    id="arrow"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                >
                    <path d="M 0 0 L 10 5 L 0 10 z" class="arrow" />
                </marker>
            </defs>
            {#each map.edges as e (`${e.source}>${e.target}`)}
                <path
                    class="edge"
                    d={path(e.source, e.target)}
                    marker-end="url(#arrow)"
                    stroke-width={Math.min(4, 1 + e.links.length / 2)}
                >
                    <title>{linkList(e.links)}</title>
                </path>
            {/each}
            {#each map.nodes as n (n.id)}
                {@const p = place.get(n.id)}
                {@const x = systems.get(n.id)}
                {@const f = findings.filter((v) => v.system === n.id).length}
                {#if p && x}
                    <a
                        href="#/systems/{n.id}"
                        class="node state-{n.state} worst-{worst(n.id)}"
                        aria-label="{n.name}, {t(`state.SoftwareSystem.${n.state}`)}"
                    >
                        <rect x={p.x} y={p.y} width={w} height={h} rx="8" />
                        <text x={p.x + 12} y={p.y + 22} class="name">{n.name}</text>
                        <text x={p.x + 12} y={p.y + 42} class="meta">
                            {t(`state.SoftwareSystem.${n.state}`)} · {t('map.components', { count: n.components })}
                        </text>
                        <text x={p.x + 12} y={p.y + 64} class="cia">
                            <tspan class="need-{x.confidentiality}">C {short[x.confidentiality]}</tspan>
                            <tspan dx="8" class="need-{x.integrity}">I {short[x.integrity]}</tspan>
                            <tspan dx="8" class="need-{x.availability}">A {short[x.availability]}</tspan>
                            <title>
                                {t('col.confidentiality')}: {need(x.confidentiality)}, {t('col.integrity')}: {need(
                                    x.integrity,
                                )}, {t('col.availability')}: {need(x.availability)}
                            </title>
                        </text>
                        {#if f > 0}
                            <text x={p.x + w - 12} y={p.y + 64} text-anchor="end" class="findings">
                                {t(f === 1 ? 'map.finding' : 'map.findings', { count: f })}
                            </text>
                        {/if}
                    </a>
                {/if}
            {/each}
        </svg>
    </div>
    <details>
        <summary>{t('map.edgeList')}</summary>
        <ul>
            {#each map.edges as e (`${e.source}>${e.target}`)}
                <li>
                    {t('map.links', {
                        source: systems.get(e.source)?.name ?? e.source,
                        target: systems.get(e.target)?.name ?? e.target,
                        links: linkList(e.links),
                    })}
                </li>
            {/each}
        </ul>
    </details>
</section>

<style>
    h1 {
        margin: 0;
        font-size: var(--t-text-xl);
    }
    .hint {
        color: var(--t-color-fg-muted);
    }
    .canvas {
        overflow: auto;
        border: 1px solid var(--t-color-border);
        border-radius: var(--t-radius-2);
        background: var(--t-color-bg-subtle);
    }
    svg {
        display: block;
        font-family: inherit;
    }
    .edge {
        fill: none;
        stroke: var(--t-color-border-strong);
    }
    .arrow {
        fill: var(--t-color-border-strong);
    }
    .node rect {
        fill: var(--t-color-bg);
        stroke: var(--t-color-border-strong);
        stroke-width: 1.5;
    }
    .node:hover rect,
    .node:focus-visible rect {
        stroke: var(--t-color-accent);
        stroke-width: 2.5;
    }
    .node.worst-error rect {
        stroke: var(--t-color-danger);
    }
    .node.worst-warning rect {
        stroke: var(--t-color-warning);
    }
    .node.state-Retired rect {
        stroke-dasharray: 6 4;
        fill: var(--t-color-bg-muted);
    }
    .name {
        font-weight: var(--t-weight-medium);
        fill: var(--t-color-fg);
        font-size: 15px;
    }
    .meta,
    .findings {
        fill: var(--t-color-fg-muted);
        font-size: 12px;
    }
    .cia {
        font-size: 12px;
        fill: var(--t-color-fg-muted);
    }
    .need-High {
        fill: var(--t-color-warning);
    }
    .need-VeryHigh {
        fill: var(--t-color-danger);
        font-weight: var(--t-weight-medium);
    }
    .worst-error .findings {
        fill: var(--t-color-danger);
    }
    .worst-warning .findings {
        fill: var(--t-color-warning);
    }
</style>
