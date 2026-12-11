<!--
  @component
  A system's connections drawn (D-18): its components as boxes with the interfaces they offer as points on their left
  edge, the other systems' components that reach it on the left and those it reaches on the right; each active link a
  line from its source to the interface it attaches to. Names link to the component's page (this system's) or to the
  other system's page. The layout is `connections.ts`; the list under it says the same in words. tarol-components'
  Graph draws nodes without ports (Tarol-Svelte 12, docs/upstream-suggestions.md).
-->
<script lang="ts">
    import type { SystemConnections, Wire } from './connections';
    import { layout } from './connections';

    interface Props {
        view: SystemConnections;
        /** The figure's accessible name. */
        label: string;
        /** A link kind's text ("calls"). */
        kindText: (kind: Wire['kind']) => string;
        /** A component kind's text ("Database"). */
        componentKind: (kind: string) => string;
    }

    const { view, label, kindText, componentKind }: Props = $props();
    const names = $derived(new Map(view.boxes.map((b) => [b.id, `${b.systemName}/${b.name}`])));
    const point = $derived(new Map(view.boxes.flatMap((b) => b.points.map((p) => [p.id, p.name]))));
    // a gentle S-curve to the next column; a line that skips one (or runs back) goes up into its lane above the boxes,
    // across, and down into the gap before its target, with rounded corners
    const path = (w: Wire): string => {
        const { from, to, lane } = w;
        if (!lane) {
            const dx = Math.max(40, Math.abs(to.x - from.x) / 2);
            return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x - 5} ${to.y}`;
        }
        const r = 8;
        return [
            `M ${from.x} ${from.y}`,
            `H ${lane.x1 - r} Q ${lane.x1} ${from.y} ${lane.x1} ${from.y - r}`,
            `V ${lane.y + r} Q ${lane.x1} ${lane.y} ${lane.x1 + (lane.x2 > lane.x1 ? r : -r)} ${lane.y}`,
            `H ${lane.x2 - (lane.x2 > lane.x1 ? r : -r)} Q ${lane.x2} ${lane.y} ${lane.x2} ${lane.y + r}`,
            `V ${to.y - r} Q ${lane.x2} ${to.y} ${lane.x2 + r} ${to.y}`,
            `H ${to.x - 5}`,
        ].join(' ');
    };
    let hover = $state<string | null>(null);
    const lit = (id: string): boolean =>
        hover !== null &&
        view.wires.some(
            (w) => (w.source === hover || w.target === hover) && (w.source === id || w.target === id || w.point === id),
        );
</script>

<figure class="diagram" aria-label={label}>
    <svg
        viewBox="0 0 {view.width} {view.height}"
        style:width="min(100%, {view.width}px)"
        role="group"
        aria-label={label}
    >
        <defs>
            <marker
                id="conn-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
            >
                <path d="M 0 0 L 10 5 L 0 10 z" class="arrowhead" />
            </marker>
        </defs>
        {#each view.wires as w (w.id)}
            <path
                d={path(w)}
                class="wire"
                class:lit={hover !== null && (w.source === hover || w.target === hover)}
                marker-end="url(#conn-arrow)"
            >
                <title>{names.get(w.source)} {kindText(w.kind)} {names.get(w.target)}:{point.get(w.point)}</title>
            </path>
        {/each}
        {#each view.boxes as b (b.id)}
            <g
                class="box"
                class:own={b.own}
                class:muted={b.state !== 'Active'}
                class:lit={hover === b.id || lit(b.id)}
                role="presentation"
                onmouseenter={() => (hover = b.id)}
                onmouseleave={() => (hover = null)}
            >
                <rect x={b.x} y={b.y} width={layout.boxWidth} height={b.height} rx="6" />
                <a href={b.own ? `#/components/${b.id}` : `#/systems/${b.systemId}`}>
                    <text x={b.x + 12} y={b.y + 19} class="name">{b.name}</text>
                </a>
                <text x={b.x + 12} y={b.y + 35} class="sub">{b.own ? componentKind(b.kind) : b.systemName}</text>
                {#each b.points as p, i (p.id)}
                    {@const y = b.y + layout.header + (i + 0.5) * layout.pointRow}
                    <circle cx={b.x} cy={y} r="5" class="point" class:unused={!p.used}>
                        <title>{p.name}: {p.offers}</title>
                    </circle>
                    <text x={b.x + 12} y={y + 4} class="point-name">{p.name}</text>
                    <text x={b.x + layout.boxWidth - 10} y={y + 4} class="offers" text-anchor="end">{p.offers}</text>
                {/each}
            </g>
        {/each}
    </svg>
</figure>

<style>
    .diagram {
        margin: 0 0 var(--t-space-4);
        /* lets the column narrow it (its min-content width is then 0) */
        overflow-x: auto;
    }
    /* narrowed to the column when wider: a person sees every box without scrolling */
    svg {
        display: block;
        height: auto;
        font-family: inherit;
    }
    .box rect {
        fill: var(--t-color-bg-subtle);
        stroke: var(--t-color-border);
    }
    .box.own rect {
        fill: var(--t-color-bg);
        stroke: var(--t-color-fg-muted);
    }
    .box.lit rect {
        stroke: var(--t-color-accent);
        stroke-width: 2;
    }
    .box.muted {
        opacity: 0.55;
    }
    .name {
        fill: var(--t-color-accent);
        font-size: 14px;
        font-weight: 600;
    }
    a:focus-visible .name {
        outline: 2px solid var(--t-color-focus);
    }
    .sub {
        fill: var(--t-color-fg-muted);
        font-size: 12px;
    }
    .point {
        fill: var(--t-color-accent);
        stroke: var(--t-color-bg);
        stroke-width: 2;
    }
    .point.unused {
        fill: var(--t-color-bg);
        stroke: var(--t-color-fg-muted);
        stroke-dasharray: 2 2;
    }
    .point-name {
        fill: var(--t-color-fg);
        font-size: 12px;
        font-family: var(--t-font-mono, monospace);
    }
    .offers {
        fill: var(--t-color-fg-muted);
        font-size: 11px;
    }
    .wire {
        fill: none;
        stroke: var(--t-color-fg-muted);
        stroke-width: 1.5;
        opacity: 0.8;
    }
    .wire.lit {
        stroke: var(--t-color-accent);
        stroke-width: 2.5;
        opacity: 1;
    }
    .arrowhead {
        fill: var(--t-color-fg-muted);
    }
</style>
